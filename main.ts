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
  } catch (err) {
    const reason: string = err instanceof Error ? err.message : String(err);
    return fail(
      `cannot read POSTS.json at ${inputPath}: ${reason}. ` +
        `Check that the file exists in the bot directory and is readable.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const reason: string = err instanceof Error ? err.message : String(err);
    return fail(
      `POSTS.json at ${inputPath} is not valid JSON: ${reason}. ` +
        `Fix the syntax error in that file and try again.`,
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    const kind: string =
      parsed === null ? "null" : Array.isArray(parsed) ? "an array" : typeof parsed;
    return fail(
      `POSTS.json at ${inputPath} must be a JSON object with a "posts" array, got ${kind}`,
    );
  }

  const postsValue: unknown = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(postsValue)) {
    const kind: string =
      postsValue === undefined ? "missing" : postsValue === null ? "null" : typeof postsValue;
    return fail(
      `POSTS.json at ${inputPath}: "posts" must be an array of X post URLs, got ${kind}`,
    );
  }
  if (postsValue.length < 1 || postsValue.length > 4) {
    return fail(
      `POSTS.json at ${inputPath}: "posts" must contain 1 to 4 entries, got ${postsValue.length}`,
    );
  }

  const posts: string[] = [];
  const seen: Set<string> = new Set<string>();
  for (const [index, entry] of (postsValue as unknown[]).entries()) {
    if (typeof entry !== "string") {
      const kind: string = entry === null ? "null" : typeof entry;
      return fail(
        `POSTS.json at ${inputPath}: posts[${index}] must be a string URL, got ${kind}`,
      );
    }
    if (!POST_URL_PATTERN.test(entry)) {
      return fail(
        `POSTS.json at ${inputPath}: posts[${index}] is not a valid X post URL ` +
          `(expected https://x.com/<user>/status/<id>): ${entry}`,
      );
    }
    if (seen.has(entry)) {
      return fail(
        `POSTS.json at ${inputPath}: duplicate post URL at posts[${index}]: ${entry}`,
      );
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
  } catch (err) {
    const reason: string = err instanceof Error ? err.message : String(err);
    return fail(
      `written file ${outputPath} could not be read back as JSON: ${reason}`,
    );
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

  const uniqueCount: number = new Set<string>(posts).size;
  const bytesWritten: number = Buffer.byteLength(payload, "utf8");
  console.log(`Validated ${posts.length} post(s); wrote ${outputPath}`);
  console.log(`Summary:`);
  console.log(` - checked: ${posts.length} post URL(s)`);
  console.log(` - format_ok: ${posts.length} post URL(s)`);
  console.log(` - unique: ${uniqueCount} unique post URL(s)`);
  console.log(` - read_back: matched ${writtenPosts.length} post URL(s)`);
  console.log(` - output: ${outputPath}`);
  console.log(` - bytes_written: ${bytesWritten}`);
  for (const post of posts) {
    console.log(` - ${post}`);
  }
}

main();
