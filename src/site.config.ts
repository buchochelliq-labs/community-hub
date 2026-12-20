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
  /**
   * GitHub Discussions, where questions, show-and-tell and ideas live. Turn
   * Discussions on in the repository's settings for this link to work.
   */
  discussionsUrl: "https://github.com/buchochelliq-labs/community-hub/discussions",
  /**
   * Comments and reactions under each post, stored in GitHub Discussions by
   * giscus (https://giscus.app). Fill these in from giscus.app once
   * Discussions is on; until then posts link to Discussions instead.
   */
  giscus: {
    repo: "buchochelliq-labs/community-hub",
    repoId: import.meta.env.GISCUS_REPO_ID as string | undefined,
    category: "Comments",
    categoryId: import.meta.env.GISCUS_CATEGORY_ID as string | undefined,
  },
  /**
   * The weekly digest's sign-up form: an email service's form endpoint that
   * takes an `email` field by POST (Buttondown, Mailchimp and most others do).
   * Unset, the home page offers RSS instead.
   */
  digestFormUrl: import.meta.env.DIGEST_FORM_URL as string | undefined,
  /**
   * The next community call. Unset, the Community page leaves the card out.
   * Example: { title: "December community call", when: "18 December, 17:00 UTC", url: "https://…" }
   */
  communityCall: undefined as { title: string; when: string; url: string } | undefined,
} as const;

/** The main navigation: the sections, then these. */
export const extraNav = [{ href: "/community/", label: "Community", key: "community" }] as const;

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
