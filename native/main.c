/**
 * @file main.c
 * @brief Database integrity checker, because I couldn't help but
 * write some C :P
 */
#define _POSIX_C_SOURCE 200809L

#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <inttypes.h>
#include <string.h>

#include <unistd.h>
#include <dirent.h>
#include <fcntl.h>
#include <sys/stat.h>

#include <sqlite3.h>

/* stdbool.h is deprecated as of C23 */
#if __STDC_VERSION__ < 202311L
#   include <stdbool.h>
#endif

/* C23+ attributes */
#if __STDC_VERSION__ >= 202311L
#   define CONST_FN [[gnu::const]]
#else
#   define CONST_FN
#endif

/* 0: consistent, 1: inconsistent, 2: inspection could not complete. */
enum { CHECK_OK, CHECK_INVALID, CHECK_ERROR };

/* As defined in project specs */
#define MAX_PHOTO_SIZE (5 * 1024 * 1024)    /* 5 MiB */

/* UUIDs are precisely 36 characters long */
#define LENGTH_CHARS_UUID 36

/* ANSI-Escaped strings for pretty terminal output */
#define ANSI_COLOR_256_OK       "\x1b[38;5;82m"
#define ANSI_COLOR_256_INFO     "\x1b[38;5;87m"
#define ANSI_COLOR_256_WARNING  "\x1b[38;5;226m"
#define ANSI_COLOR_256_ERROR    "\x1b[38;5;196m"
#define ANSI_BOLD               "\x1b[1m"
#define ANSI_RESET              "\x1b[0m"

#define ANSI_COLOR_OK      ANSI_COLOR_256_OK
#define ANSI_COLOR_INFO    ANSI_COLOR_256_INFO
#define ANSI_COLOR_WARN    ANSI_COLOR_256_WARNING
#define ANSI_COLOR_ERROR   ANSI_COLOR_256_ERROR

/* Pretty strings for terminals supporting ANSI escape sequences. */
#define PRETTY_PASS  ANSI_COLOR_OK "PASS" ANSI_RESET
#define PRETTY_FAIL  ANSI_COLOR_ERROR "FAIL" ANSI_RESET
#define PRETTY_ERROR ANSI_COLOR_ERROR "ERROR" ANSI_RESET

typedef enum color_mode
{
    COLOR_AUTO,
    COLOR_ALWAYS,
    COLOR_NEVER
}
color_mode_e;

static color_mode_e color_mode = COLOR_AUTO;

/*
 * Decide independently for stdout and stderr. Explicit options override
 * the environment and terminal detection.
 */
static bool use_color(FILE* stream)
{
    if (color_mode == COLOR_ALWAYS)
        return true;
    if (color_mode == COLOR_NEVER)
        return false;

    const char* no_color = getenv("NO_COLOR");
    const char* term = getenv("TERM");

    return !(no_color && *no_color)
        && !(term && strcmp(term, "dumb") == 0)
        && isatty(fileno(stream)) == 1;
}

static const char* status_text(FILE* stream, int result)
{
    const bool colored = use_color(stream);

    switch (result)
    {
        case CHECK_OK:
            return colored ? PRETTY_PASS : "PASS";
        case CHECK_INVALID:
            return colored ? PRETTY_FAIL : "FAIL";
        default:
            return colored ? PRETTY_ERROR : "ERROR";
    }
}


CONST_FN
static inline int combine(int a, int b)
{
    return a > b ? a : b;
}


static int sql_error(sqlite3* db)
{
    fprintf(stderr, "SQLite: %s\n", sqlite3_errmsg(db));
    return CHECK_ERROR;
}


/*
 * A successful integrity_check returns exactly one row containing "ok".
 * Foreign key and duplicate vote checks should return no rows.
 */
static int check_query(sqlite3* db,
                       const char* sql,
                       const char* label,
                       bool expect_ok)
{
    sqlite3_stmt* stmt = NULL;

    if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) != SQLITE_OK)
        return sql_error(db);

    int  result   = CHECK_OK;
    bool saw_row = false;
    int  rc;

    while ((rc = sqlite3_step(stmt)) == SQLITE_ROW)
    {
        const unsigned char* value = sqlite3_column_text(stmt, 0);

        if (!expect_ok || saw_row || !value || strcmp((const char*)value, "ok") != 0)
        {
            fprintf(stderr, "[%s] %s: %s\n", status_text(stderr, CHECK_INVALID), label,
                    value ? (const char*)value : "(null)");

            result = CHECK_INVALID;
        }

        saw_row = true;
    }

    if (rc != SQLITE_DONE)
        result = sql_error(db);

    if (expect_ok && !saw_row && result == CHECK_OK)
        result = CHECK_INVALID;

    if (sqlite3_finalize(stmt) != SQLITE_OK)
        result = sql_error(db);

    printf("[%s] %s\n", status_text(stdout, result), label);

    return result;
}


static int query_count(sqlite3* db, const char* sql, sqlite3_int64* count)
{
    sqlite3_stmt* stmt = NULL;

    if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) != SQLITE_OK)
        return sql_error(db);

    int result = CHECK_OK;

    if (sqlite3_step(stmt) != SQLITE_ROW)
        result = sql_error(db);

    else
    {
        *count = sqlite3_column_int64(stmt, 0);

        if (sqlite3_step(stmt) != SQLITE_DONE)
            result = sql_error(db);
    }

    if (sqlite3_finalize(stmt) != SQLITE_OK)
        result = sql_error(db);

    return result;
}


/*
 * Match the server's lowercase UUID plus .jpg or .png naming rule.
 * Reject paths, embedded NUL bytes, and unexpected extensions.
 */
static bool valid_filename(const char* name, size_t len)
{
    if (!name || len > 41 || len < 40  || strlen(name) != len)
        return false;

    for (size_t i = 0; i < LENGTH_CHARS_UUID; ++i)
    {
        /* Make sure hyphens are at their correct offsets in the UUID. */
        if (i == 8 || i == 13 || i == 18 || i == 23)
        {
            if (name[i] != '-')
                return false;
        }

        /* Any other space should have a lowercase alphanumeric. */
        else if (!strchr("0123456789abcdef", name[i]))
            return false;
    }

    return strcmp(name + 36, ".jpg")  == 0
        || strcmp(name + 36, ".jpeg") == 0
        || strcmp(name + 36, ".png")  == 0;
}

/* Use a directory-relative descriptor and refuse symlinks. */
static int check_photo(int dir_fd, const char* name)
{
    static const unsigned char png[]  = {0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
    static const unsigned char jpeg[] = {0xff, 0xd8, 0xff};

    if (dir_fd < 0)
    {
        fprintf(stderr, "[%s] Missing photo: %s\n", status_text(stderr, CHECK_INVALID), name);
        return CHECK_INVALID;
    }

    const int fd = openat(dir_fd, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);

    if (fd < 0)
    {
        const int saved = errno;
        fprintf(stderr, "Photo %s: %s\n", name, strerror(saved));
        return (saved == ENOENT || saved == ELOOP ? CHECK_INVALID : CHECK_ERROR);
    }

    int result = CHECK_OK;
    struct stat info;

    if (fstat(fd, &info) != 0)
    {
        perror("fstat");
        result = CHECK_ERROR;
    }
    else if (!S_ISREG(info.st_mode) || info.st_size <= 0 || info.st_size > MAX_PHOTO_SIZE)
    {
        fprintf(stderr, "[%s] Invalid photo file or size: %s\n", status_text(stderr, CHECK_INVALID), name);
        result = CHECK_INVALID;
    }
    else
    {
        unsigned char header[sizeof png];
        size_t used = 0;

        while (used < sizeof header)
        {
            const ssize_t n = read(fd, header + used, sizeof header - used);
            
            if (n < 0 && errno == EINTR)
                continue;
            
            if (n < 0)
            {
                perror("Read photo");
                result = CHECK_ERROR;
                break;
            }
            if (n == 0)
                break;

            used += (size_t)n;
        }

        if (result == CHECK_OK)
        {
            const bool is_png = strcmp(name + 36, ".png") == 0;

            const unsigned char* signature = is_png ? png : jpeg;
            
            size_t size = is_png ? sizeof png : sizeof jpeg;
            if (used < size || memcmp(header, signature, size) != 0)
            {
                fprintf(stderr, "[%s] Image signature mismatch: %s\n", status_text(stderr, CHECK_INVALID), name);
                result = CHECK_INVALID;
            }
        }
    }

    if (close(fd) != 0)
    {
        perror("Close photo");
        result = CHECK_ERROR;
    }
    return result;
}

static int check_references(sqlite3* db, int dir_fd)
{
    sqlite3_stmt* stmt = NULL;

    if (sqlite3_prepare_v2(db, "SELECT id, image_path FROM pets", -1, &stmt, NULL) != SQLITE_OK)
        return sql_error(db);

    int result = CHECK_OK;
    int rc;

    while ((rc = sqlite3_step(stmt)) == SQLITE_ROW)
    {
        const char* name = (const char*)sqlite3_column_text(stmt, 1);

        int len = sqlite3_column_bytes(stmt, 1);

        if (!valid_filename(name, (size_t)len))
        {
            fprintf(stderr, "[%s] Invalid filename for pet %lld\n", status_text(stderr, CHECK_INVALID),
                    (long long)sqlite3_column_int64(stmt, 0));
            result = combine(result, CHECK_INVALID);
            continue;
        }
        result = combine(result, check_photo(dir_fd, name));
    }

    if (rc != SQLITE_DONE)
        result = sql_error(db);
    if (sqlite3_finalize(stmt) != SQLITE_OK)
        result = sql_error(db);

    printf("[%s] Photo references, sizes and signatures\n",
           status_text(stdout, result));
    return result;
}

static int check_directory(sqlite3* db, DIR* dir)
{
    if (!dir)
    {
        printf("[%s] No orphaned files (uploads directory absent)\n",
               status_text(stdout, CHECK_OK));
        return CHECK_OK;
    }

    sqlite3_stmt* stmt = NULL;

    if (sqlite3_prepare_v2(db, "SELECT 1 FROM pets WHERE image_path = ?", -1,
                           &stmt, NULL) != SQLITE_OK)
    {
        return sql_error(db);
    }

    int       result = CHECK_OK;
    uintmax_t files  = 0;
    uintmax_t bytes  = 0;

    for (;;)
    {
        errno = 0;
        
        struct dirent* entry = readdir(dir);
        int captured_err = errno;
        
        if (!entry)
        {
            if (captured_err)
            {
                perror("readdir");
                result = CHECK_ERROR;
            }
            break;
        }
        
        const char* name = entry->d_name;
        
        if (strcmp(name, ".") == 0 || strcmp(name, "..") == 0)
            continue;
        
        struct stat info;
        if (fstatat(dirfd(dir), name, &info, AT_SYMLINK_NOFOLLOW) != 0)
        {
            perror("fstatat");
            result = CHECK_ERROR;
            continue;
        }

        if (!S_ISREG(info.st_mode))
        {
            fprintf(stderr, "[%s] Unexpected non-regular upload entry: %s\n", status_text(stderr, CHECK_INVALID), name);
            result = combine(result, CHECK_INVALID);
            continue;
        }

        ++files;

        if (info.st_size < 0 || (uintmax_t)info.st_size > UINTMAX_MAX - bytes)
        {
            fprintf(stderr, "Storage size overflow\n");
            result = CHECK_ERROR;
        }
        else
            bytes += (uintmax_t)info.st_size;

        if (sqlite3_bind_text(stmt, 1, name, -1, SQLITE_TRANSIENT) != SQLITE_OK)
        {
            result = sql_error(db);
            break;
        }

        int rc = sqlite3_step(stmt);
        if (rc == SQLITE_DONE)
        {
            fprintf(stderr, "[%s] Orphaned file: %s\n", status_text(stderr, CHECK_INVALID), name);
            result = combine(result, CHECK_INVALID);
        }
        else if (rc != SQLITE_ROW)
        {
            result = sql_error(db);
            break;
        }
        if (sqlite3_reset(stmt) != SQLITE_OK)
        {
            result = sql_error(db);
            break;
        }
    }

    if (sqlite3_finalize(stmt) != SQLITE_OK)
        result = sql_error(db);

    printf("[%s] Upload directory consistency\n",
           status_text(stdout, result));

    printf("Upload files: %" PRIuMAX "\nStorage bytes: %" PRIuMAX "\n", files, bytes);
    return result;
}


static void usage(FILE* stream, const char* program)
{
    fprintf(stream,
            "Usage: %s --database PATH --uploads DIRECTORY [--color=WHEN]\n"
            "Inspect Ugly Pets storage read-only. Stop the server first.\n"
            "  --color=auto     Color terminal output only (default).\n"
            "  --color=always   Always use color (also --color).\n"
            "  --color=never    Never use color (also --no-color).\n"
            "  Auto mode respects NO_COLOR and TERM=dumb.\n"
            "Exit status: 0 clean, 1 inconsistent, 2 operational error.\n",
            program);
}

int main(int argc, char** argv)
{
    const char* database = NULL;
    const char* uploads  = NULL;

    if (argc == 2 && strcmp(argv[1], "--help") == 0)
    {
        usage(stdout, argv[0]);
        return CHECK_OK;
    }
    for (int i = 1; i < argc; ++i)
    {
        if (i + 1 < argc && strcmp(argv[i], "--database") == 0 && !database)
            database = argv[++i];
        else if (i + 1 < argc && strcmp(argv[i], "--uploads") == 0 && !uploads)
            uploads = argv[++i];
        else if (strcmp(argv[i], "--color=auto") == 0)
            color_mode = COLOR_AUTO;
        else if (strcmp(argv[i], "--color=always") == 0 || strcmp(argv[i], "--color") == 0)
            color_mode = COLOR_ALWAYS;
        else if (strcmp(argv[i], "--color=never") == 0 || strcmp(argv[i], "--no-color") == 0)
            color_mode = COLOR_NEVER;
        else
        {
            usage(stderr, argv[0]);
            return CHECK_ERROR;
        }
    }
    if (!database || !uploads)
    {
        usage(stderr, argv[0]);
        return CHECK_ERROR;
    }

    sqlite3* db = NULL;
    if (sqlite3_open_v2(database, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK)
    {
        fprintf(stderr, "Cannot open database: %s\n", db ? sqlite3_errmsg(db) : "out of memory");
        sqlite3_close(db);
        return CHECK_ERROR;
    }

    int result = CHECK_OK;
    /* A read transaction keeps all SQL queries on one database snapshot. */
    if (sqlite3_exec(db, "BEGIN", NULL, NULL, NULL) != SQLITE_OK)
    {
        result = sql_error(db);
        goto cleanup;
    }
    
    puts("Ugly Pets Integrity Checker\n===========================");
    result = combine(result, check_query(db, "PRAGMA integrity_check", "Database integrity", true));
    result = combine(result, check_query(db, "PRAGMA foreign_key_check", "Foreign key consistency", false));
    result = combine(result, check_query(db,
        "SELECT pet_id FROM votes GROUP BY user_id, pet_id HAVING COUNT(*) > 1",
        "Vote uniqueness", false));

    sqlite3_int64 users = 0, pets = 0, votes = 0;
    
    int counts = query_count(db, "SELECT COUNT(*) FROM users", &users);
    counts     = combine(counts, query_count(db, "SELECT COUNT(*) FROM pets", &pets));
    counts     = combine(counts, query_count(db, "SELECT COUNT(*) FROM votes", &votes));
    result     = combine(result, counts);
    
    if (counts == CHECK_OK)
        printf("Users: %lld\nPets: %lld\nVotes: %lld\n", (long long)users, (long long)pets, (long long)votes);

    DIR* dir = NULL;
    int fd = open(uploads, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);

    if (fd >= 0)
    {
        dir = fdopendir(fd);
        if (!dir)
        {
            perror("fdopendir");
            close(fd);
            result = CHECK_ERROR;
            goto cleanup;
        }
    }
    else if (errno != ENOENT)
    {
        perror("open uploads directory");
        result = CHECK_ERROR;
        goto cleanup;
    }

    result = combine(result, check_references(db, dir ? dirfd(dir) : -1));
    result = combine(result, check_directory(db, dir));
    
    if (dir && closedir(dir) != 0)
    {
        perror("closedir");
        result = CHECK_ERROR;
    }

cleanup:
    if (sqlite3_close(db) != SQLITE_OK)
        result = CHECK_ERROR;

    puts(result == CHECK_OK ? "Result: All integrity checks passed." :
         result == CHECK_INVALID ? "Result: Storage inconsistencies detected." :
         "Result: Inspection could not complete reliably.");
    
    return result;
}
