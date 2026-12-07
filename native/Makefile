CC ?= cc
CPPFLAGS += $(shell pkg-config --cflags sqlite3)
CFLAGS ?= -O2 -g
CFLAGS += -std=c23 -Wall -Wextra -Wpedantic -Wconversion
LDLIBS += $(shell pkg-config --libs sqlite3)

.PHONY: all test clean
all: ugly-pets-check

ugly-pets-check: main.c
	$(CC) $(CPPFLAGS) $(CFLAGS) $(LDFLAGS) -o $@ $< $(LDLIBS)

test: ugly-pets-check
	python3 tests/test_checker.py ./ugly-pets-check

clean:
	$(RM) ugly-pets-check
