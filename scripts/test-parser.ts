import { parseAvailability } from "../lib/parseAvailability";

const E = 1380, L = 1560;
const h = (x: number, m = 0) => x * 60 + m;
type Exp = [number, number, number][]; // day, start, end
const cases: [string, Exp][] = [
  ["Mon to Wed evenings, and Friday from 5 till close", [[0, h(17), E], [1, h(17), E], [2, h(17), E], [4, h(17), L]]],
  ["Hi, I can do daytimes Monday, Tuesday and Wednesday this week. Thanks, Priya", [[0, h(9), h(17)], [1, h(9), h(17)], [2, h(9), h(17)]]],
  ["thurs fri sat, 5pm onwards, can close", [[3, h(17), L], [4, h(17), L], [5, h(17), L]]],
  ["Tue, Thu and Sat from 4 until half 11", [[1, h(16), h(23, 30)], [3, h(16), h(23, 30)], [5, h(16), h(23, 30)]]],
  ["Weekend days only please, 10 to 6", [[5, h(10), h(18)], [6, h(10), h(18)]]],
  ["Fri + Sat nights from 6, happy to do lates", [[4, h(18), L], [5, h(18), L]]],
  ["Wednesday and Thursday daytime, eleven till five.", [[2, h(11), h(17)], [3, h(11), h(17)]]],
  ["I can do Sunday evening", [[6, h(17), E]]],
  ["Friday daytime and Sunday from 5", [[4, h(9), h(17)], [6, h(17), E]]],
  ["any day", [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 480, L] as [number, number, number])],
  ["all week anytime", [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 480, L] as [number, number, number])],
  ["every day", [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 480, L] as [number, number, number])],
  ["not Friday", [0, 1, 2, 3, 5, 6].map((d) => [d, 480, L] as [number, number, number])],
  ["can't do Sat", [0, 1, 2, 3, 4, 6].map((d) => [d, 480, L] as [number, number, number])],
  ["any day evenings except Sunday", [0, 1, 2, 3, 4, 5].map((d) => [d, 1020, E] as [number, number, number])],
  ["Mon-Fri mornings", [0, 1, 2, 3, 4].map((d) => [d, 480, 720] as [number, number, number])],
  ["Thursday through Saturday 17:00-23:00", [3, 4, 5].map((d) => [d, h(17), h(23)] as [number, number, number])],
  ["Sat to Mon afternoon", [[0, 720, 1020], [5, 720, 1020], [6, 720, 1020]]],
  ["Tue 5pm-11pm", [[1, h(17), h(23)]]],
  ["Tue 5-11pm", [[1, h(17), h(23)]]],
  ["Tue 1700", [[1, h(17), E]]],
  ["Tue quarter to 6 till half past 10", [[1, h(17, 45), h(22, 30)]]],
  ["weekdays lunch", [0, 1, 2, 3, 4].map((d) => [d, 660, 900] as [number, number, number])],
  ["Sat", [[5, 480, L]]],
];

let fail = 0;
for (const [text, exp] of cases) {
  const got = parseAvailability(text).slots.map((s) => [s.day, s.start_min, s.end_min]);
  const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) {
    fail++;
    console.log("FAIL", JSON.stringify(text), "\n  got", JSON.stringify(parseAvailability(text).summary), "\n  exp", JSON.stringify(exp));
  }
}
const none = parseAvailability("see you soon, thanks");
if (none.slots.length || none.summary.length) { fail++; console.log("FAIL empty"); }
const s = parseAvailability("I can do Sunday evening").summary[0];
if (s !== "Sun 17:00–23:00") { fail++; console.log("FAIL summary", s); }
console.log(fail ? `${fail} failed` : `all ${cases.length + 2} passed`);
process.exit(fail ? 1 : 0);
