export default {
  extends: ['@commitlint/config-conventional'],
  defaultIgnores: true,
  // The built-in matcher misses GitHub's full PR merge subject.
  // Dependabot bump bodies list URLs longer than 100 characters.
  ignores: [
    (message) => /^Merge pull request #\d+ from \S+/.test(message),
    (message) => /^chore\(deps(-dev)?\): bump /.test(message),
  ],
};
