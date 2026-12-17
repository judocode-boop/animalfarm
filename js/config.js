/* =====================================================================
   BULL MARKET — SETTINGS  (safe to edit)
   ===================================================================== */
window.GAME_CONFIG = {
  title: "Bull Market",
  tagline: "The business trivia showdown",

  defaultQuestionCount: 12,   // questions per game (host can change in the lobby)
  questionSeconds: 20,        // time for multiple choice / true-false
  estimateSeconds: 25,        // time for "closest guess" questions
  wordSeconds: 90,            // time for the Word Market (Wordle-style) round
  wordRoundOn: true,          // include a Word Market round by default
  maxGuesses: 6,              // guesses allowed in Word Market
  suddenDeathOn: false,       // offer the Sudden Death finale by default
  suddenDeathSeconds: 60,     // length of Sudden Death
  suddenDeathFinish: 10,      // net correct answers needed to reach the finish line

  /* Unique prefix so your rooms never collide with other people's games.
     Changing it is fine; just keep it letters/numbers/dashes. */
  roomPrefix: "bullmkt-agbiz-",

  /* Words blocked from nicknames (lowercase). The host can also tap a name to remove it. */
  blockedWords: ["fuck", "shit", "bitch", "cunt", "dick", "pussy", "nigg", "fag", "slut", "whore", "rape", "cock", "penis", "vagina", "porn", "nazi", "hitler", "retard"]
};
