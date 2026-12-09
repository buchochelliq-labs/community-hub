/**
 * Everything specific to this hub. Sections are the kinds of post; each is a
 * folder in src/content/ and a page at /<key>/.
 */
export const site = {
  name: "Buchochelliq Labs Community Hub",
  shortName: "Community Hub",
  tagline: "Announcements, articles, blogs and developer diaries from Buchochelliq Labs.",
  github: "https://github.com/buchochelliq-labs",
  repo: "https://github.com/buchochelliq-labs/community-hub",
  // The marketplace is a separate site; set MARKETPLACE_URL once it has an address.
  marketplaceUrl: import.meta.env.MARKETPLACE_URL as string | undefined,
} as const;

export const sections = {
  announcements: {
    title: "Announcements",
    singular: "Announcement",
    description: "News, releases and changes from Buchochelliq Labs.",
  },
  articles: {
    title: "Articles",
    singular: "Article",
    description: "Guides, explainers and longer pieces.",
  },
  blog: {
    title: "Blog",
    singular: "Blog post",
    description: "Notes and thoughts from the Buchochelliq Labs team.",
  },
  diaries: {
    title: "Developer diaries",
    singular: "Diary entry",
    description: "Progress logs from the people building each project.",
  },
} as const;

export type SectionKey = keyof typeof sections;
export const sectionKeys = Object.keys(sections) as SectionKey[];
