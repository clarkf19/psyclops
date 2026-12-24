// Stare Down: whoever blinks first loses.

const READY_MS = 600;  // blinks in the first moment don't count
const SHUT_MS = 45;    // eyes must stay shut this long, over two pictures, so one bad picture can't end the game
const AWAY_MS = 900;   // looking somewhere else for this long is giving up
const FAR = 0.4;       // how far from the middle counts as somewhere else, in screen widths

/** The monsters, and how long each can stare, in seconds. */
export const RIVALS = [{ name: "Pip", lasts: 7 }, { name: "Gus", lasts: 13 }, { name: "Big Bertha", lasts: 20 }];

/** Watches one pair of eyes. */
export class Referee {
  constructor(began, centre) { Object.assign(this, { began, centre, shut: null, away: null }); }

  /** Takes every look. Returns "blink", "away", or nothing while they are still staring. */
  see({ t, seen, blink, gaze }) {
    if (t < this.began + READY_MS) return null;
    if (seen && blink) {
      if (this.shut === null) this.shut = t;
      else if (t - this.shut >= SHUT_MS) return "blink";
      return null;
    }
    this.shut = null;
    const here = seen && (!gaze || Math.hypot(gaze[0] - this.centre[0], gaze[1] - this.centre[1]) < FAR);
    if (here) this.away = null;
    else if (this.away === null) this.away = t;
    else if (t - this.away >= AWAY_MS) return "away";
    return null;
  }
}
