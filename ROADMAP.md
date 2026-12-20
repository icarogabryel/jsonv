# JSONV Roadmap

> Status reflects the functionality currently implemented in the repository.
> Items remain unchecked when they are only partially implemented or only
> documented.

## 1. Core Parsing

- [x] Parse JSON documents;
- [x] Report errors with useful source locations;
- [x] Support comments;
- [x] Support trailing commas;
- [x] Output standard JSON.

## 2. Variables

- [x] Implement variable declarations using `$identifier: value`;
- [x] Implement variable references using `$identifier`;
- [x] Resolve variables regardless of declaration order;
- [x] Implement variable scoping;
  - [x] Use the containing object scope;
  - [x] Allow child objects to inherit parent variables;
  - [x] Allow local variable declarations to shadow inherited variables.
- [x] Exclude variable declarations (and comma when necessary) from the final
      output;
- [x] Detect undefined variable references;
- [x] Detect circular references;
- [x] Warn about unused variable declarations.

## 3. API

- [x] Accept JSONV file path;
- [x] Export the public API through the package entry point.

## 4. CLI

- [x] Implement a command-line interface.

## 5. Documentation

- [ ] Create and release documentation site.

## 6. Release

- [ ] Configure the npm package for distribution on every launch.
