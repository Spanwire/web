/** The English copy of what the last clean-up did (#68), and the note at Archive that the working copies go too. */
export const EN_CLEAN_UP = {
  cleanUpTitle: "Last clean-up",
  archivedCleared: "On stations that clean up, their working copies go too, once everything in them is pushed.",
  cleanUpNothingYet: "No clean-up ran yet.",
  cleanUpRan: "The last clean-up ran {when} and freed {freed}.",
  cleanUpRemoved: "Removed ({n})",
  cleanUpKept: "Kept ({n})",
  cleanUpWhat: {
    copy: "Working copy",
    build_output: "Build output",
  },
  cleanUpWhy: {
    uncommitted: "uncommitted changes or untracked files",
    unpushed: "commits or tags that are on no remote",
    stash: "a stash",
    operation: "an unfinished merge, rebase or the like, or a locked worktree",
    ignored_files: "ignored files that aren't known build output, an .env for example",
    submodules: "submodules, which the station doesn't check",
    in_use: "its session runs, or a program works in it",
    shared: "another session uses it, or somebody did after its session ended",
    needed: "another copy needs it, a worktree of it for example",
    outside: "it isn't in the station's allowed folders, or no longer what the session made",
    mounted: "something is mounted in it",
    remote: "its remote couldn't be asked",
    failed: "removing it failed",
    unknown: "the station couldn't tell, or a newer reason than the page",
  },
};
