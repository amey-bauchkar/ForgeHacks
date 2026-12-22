# Submission checklist

Deadline: **27 December 2026, 10:30 PM India time** (12:00 PM US Eastern). Rules last read on 22 December 2026:
<https://forgehacks-december-2026.devpost.com/rules>. Aim to finish on 26 December.

## First, safety

- [ ] Delete **all** old Groq keys at <https://console.groq.com/keys>, in every account that was used.
- [ ] Delete `env.txt` in the parent folder. Never upload the parent folder: it holds old plans and keys.
- [ ] Make one new key only if you want to record more runs. Keep it outside this repo.

## Checks that only people can do

- [ ] Run the test with people (`#/people` in the app). Ask 5 to 10 adults. They keep their own answers and give you the saved file. Then open "For the team"
      on the same page and choose the files. Put the real numbers into the Devpost text. If you have no time, leave "not run yet".
- [ ] A native speaker reads the Hindi in `app/static/words.js`. After the check, change the line `unchecked` there and the notes in the README, LIMITS and Devpost text.
- [ ] Forward `samples/forward-switch.eml` to yourself with a real mail app, for example Thunderbird. Write down which app and version, and if the new sentence shows.

## Code

- [ ] Follow the README on a different computer. The app must start.
- [ ] Run `python -m pytest`. All tests must pass.
- [ ] Create an empty **public** GitHub repo and push only this folder (commands are in `docs/DEPLOY.md`).
- [ ] Open the repo in a private browser window. Check that the README pictures and the diagram show.
- [ ] Check the author name on the commits. It comes from this computer's git settings.

## Devpost

- [ ] All team members are registered and added to the project. Students, 13 or older, 1 to 4 people.
- [ ] Anyone under 18 has permission from a parent or guardian.
- [ ] One submission for the team. Track: **AI + Cybersecurity**.
- [ ] Title, short description and written description (copy from `docs/DEVPOST.md`, change it to your own voice).
- [ ] The description covers: problem and users, technical approach and how AI is used, real-world impact.
- [ ] Earlier work is stated. We made planning notes and a small throwaway test before this repo. Say so.
- [ ] AI help is stated: this code and these texts were written with an AI coding tool.
- [ ] Public video on YouTube or Vimeo, 3 minutes or less. **No video means not eligible.**
- [ ] Public GitHub link. **No code means not eligible.**
- [ ] Screenshots from `docs/images/`.
- [ ] Optional: link to a running app (`docs/DEPLOY.md`).
- [ ] Every team member can explain the app, the four rules and the limits without notes.

## Last look

- [ ] Numbers in the Devpost text match the numbers in the app.
- [ ] Press **Submit**, then open the public project page and check it says "Submitted".
