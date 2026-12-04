export type MorningDataSource = "pipeline" | "fixtures";

export type MorningPackage = {
  date: string;
  markdown: string;
  stand: string | null;
  title: string | null;
};

export type MorningListEntry = {
  date: string;
  stand: string | null;
  title: string | null;
};
