import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Validate POSTS.json from the bot directory and write a verified,
// pretty-printed copy into the output directory.

const POST_URL_PATTERN: RegExp =
  /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/[0-9]+$/;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function loadPosts(botDir: string): string[] {
  const inputPath: string = join(botDir, "POSTS.json");
  let raw: string;
  try {
    raw = readFileSync(inputPath, "utf8");
  } catch {
    return fail(`cannot read ${inputPath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("POSTS.json is not valid JSON");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return fail("POSTS.json must be a JSON object");
  }

  const postsValue: unknown = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(postsValue)) {
    return fail("posts must be an array");
  }
  if (postsValue.length < 1 || postsValue.length > 4) {
    return fail(`posts must contain 1 to 4 entries, got ${postsValue.length}`);
  }

  const posts: string[] = [];
  const seen: Set<string> = new Set<string>();
  for (const entry of postsValue as unknown[]) {
    if (typeof entry !== "string") {
      return fail("every post entry must be a string");
    }
    if (!POST_URL_PATTERN.test(entry)) {
      return fail(`invalid X post URL: ${entry}`);
    }
    if (seen.has(entry)) {
      return fail(`duplicate post URL: ${entry}`);
    }
    seen.add(entry);
    posts.push(entry);
  }
  return posts;
}

function main(): void {
  const botDir: string = process.env.MAKEFUN_BOT_DIR ?? ".";
  const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? "out";

  const posts: string[] = loadPosts(botDir);

  const payload: string = JSON.stringify({ posts }, null, 2) + "\n";
  mkdirSync(outputDir, { recursive: true });
  const outputPath: string = join(outputDir, "POSTS.json");
  writeFileSync(outputPath, payload, "utf8");

  // Read the written copy back and confirm it still holds exactly the
  // URLs that passed validation, so a truncated or altered write is
  // reported instead of silently accepted.
  let written: unknown;
  try {
    written = JSON.parse(readFileSync(outputPath, "utf8"));
  } catch {
    return fail(`written file ${outputPath} could not be read back`);
  }
  const writtenPosts: unknown =
    typeof written === "object" && written !== null
      ? (written as { posts?: unknown }).posts
      : undefined;
  if (
    !Array.isArray(writtenPosts) ||
    writtenPosts.length !== posts.length ||
    writtenPosts.some((entry: unknown, index: number) => entry !== posts[index])
  ) {
    return fail(`written file ${outputPath} does not match the validated posts`);
  }

  console.log(`Validated ${posts.length} post(s); wrote ${outputPath}`);
  for (const post of posts) {
    console.log(` - ${post}`);
  }
}

main();
