# JSONV Roadmap

> Status reflects the functionality currently implemented in the repository.
> Items remain unchecked when they are only partially implemented or only
> documented.

## 1. Core Parsing

- [ ] Parse JSON documents;
- [ ] Report errors with useful source locations;
- [ ] Support comments;
- [ ] Support trailing commas;
- [ ] Output standard JSON.

## 2. Variables

- [ ] Implement variable declarations using `$identifier: value`;
- [ ] Implement variable references using `$identifier`;
- [ ] Resolve variables regardless of declaration order;
- [ ] Implement variable scoping;
  - [ ] Use the containing object scope;
  - [ ] Allow child objects to inherit parent variables;
  - [ ] Allow local variable declarations to shadow inherited variables.
- [ ] Exclude variable declarations (and comma when necessary) from the final
      output;
- [ ] Detect undefined variable references;
- [ ] Detect circular references;
- [ ] Warn about unused variable declarations.

## 3. API

- [ ] Accept JSONV file path;
- [ ] Export the public API through the package entry point.

## 4. CLI

- [ ] Implement a command-line interface.

## 5. Documentation

- [ ] Create and release MKDocs documentation.

## 6. Release

- [ ] Configure the npm package for distribution on every launch.
