/**
 * App Updates changelog data.
 *
 * HOW TO ADD A NEW ENTRY:
 * 1. Add a new object at the TOP of the `appUpdates` array (newest first).
 * 2. Use the date the feature was merged (YYYY-MM-DD format).
 * 3. Write each change in plain, non-technical language that helps users
 *    understand what's new and how to use it.
 * 4. If multiple changes land on the same date, group them under one entry.
 */

export interface AppUpdate {
  date: string; // YYYY-MM-DD
  title: string;
  changes: string[];
}

export const appUpdates: AppUpdate[] = [
  {
    date: "2026-03-22",
    title: "HackDuke Superfan Launch",
    changes: [
      "Welcome to the HackDuke Superfan Project! This is an AI-powered college sports fan video generator built by students at HackDuke 2026.",
      "Two starter characters included: The Cameron Phantom (a Duke superfan) and Franklin Street Frank (a UNC superfan). Use them as inspiration to create your own!",
      "Full video generation pipeline: pick a character, find a story, generate a script, create video scenes one by one, and stitch them into a final video.",
      "Rap Battle mode: pit two rival characters against each other in an AI-generated rap battle video.",
      "Check out the characters/ folder in the repo to learn how to create your own characters and submit a PR.",
    ],
  },
];
