# MyGit

A mini Git-inspired version control system built using Node.js.

## Features

- Initialize repository
- Add files to staging area
- Commit changes
- View commit history
- Checkout previous commits
- Repository status tracking
- Detect modified, deleted, and untracked files

## Commands

### Initialize repository

```bash
node index.js init
```

### Add file

```bash
node index.js add <file>
```

### Commit changes

```bash
node index.js commit "message"
```

### View commit history

```bash
node index.js log
```

### Checkout commit

```bash
node index.js checkout <commitHash>
```

### Show repository status

```bash
node index.js status
```

---

## Concepts Implemented

- SHA-256 hashing
- Content-addressable object storage
- Commit chaining
- HEAD pointer
- Staging area
- Snapshot-based commits
- File restoration system

---

## Tech Stack

- Node.js
- JavaScript
- File System APIs
- Crypto module