import type { ChangelogConfig } from 'changelogen';

export default {
  // Leave authors out of the changelog. changelogen otherwise sends every commit
  // author's email to ungh.cc to find a GitHub username, and prints the email when it
  // finds none. An empty string matches every author, which skips both; `noAuthors`
  // alone only hides the section.
  excludeAuthors: [''],
  noAuthors: true,
} satisfies Partial<ChangelogConfig>;
