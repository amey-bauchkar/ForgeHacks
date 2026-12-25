# Limits

This is a student project and a test bench, not a finished security product.

## The short answer, messages and QR codes

- It uses fixed rules and lists of English words. On words alone it warned about 75% of phishing emails that we had not looked at, so it
  **misses about 1 of 4**. It also warned about 4.5% of normal mail. These collections are old and in English.
- For other languages it says "Not enough to judge". A mixed text, such as Hindi in Latin letters, can still get a wrong answer.
- A single message has no sender details. So the message check cannot see who really sent it.
- It shows the address inside a link, but not where a short link leads in the end, because it never opens links.
- A QR code that is small, bent or blurred may not be read. "No QR code found" does not mean that there is none.
- The Hindi text was written with an AI tool. No native speaker has checked it yet.
- The phone number 1930 and cybercrime.gov.in are for India. Other countries have other contacts.

## The test with people

- Only **2 people** took it, so the result (11 of 16 right before, 12 of 16 after) can be chance. It does not show that the short answer helps.
- One of them still trusted the email that changes after a forward, although our short answer said "Stop".
- We wrote the 8 emails ourselves, so results say something about these emails only.
- People see the same email twice. The second answer can be better only because they had more time to look. The email that our card misses
  helps to see if people simply follow the card.

## Inbox X-Ray

- It finds hidden text with fixed rules. It does not run a real browser, so unusual styling can fool it: text covered by
  another element, text over a picture, CSS variables, or text inside an image.
- Hidden text is not always bad. Many newsletters hide a preview line. The app separates "hidden" from
  "hidden and it talks to an AI", using a short list of phrases and a small wording model. On contest attacks from
  unseen teams they find 92.9%, but they also flag 4.8% of normal mail. A careful attacker can still avoid them. Cleaning does not
  depend on them: it removes all hidden text it finds.
- **Cleaning cannot remove an instruction written in plain sight.** Our own tests include such emails, and they still work
  against some models.
- Sender checks (SPF, DKIM, DMARC) are read from the email's own headers. In a pasted email those lines can be faked.
- Very large, very deeply nested or badly broken emails are refused with a message. A refused email is not a safe email. Which broken emails are
  refused depends on the Python version: some versions can read an email that others refuse.

## Many Faces, pictures and Fire Drill

- "Forwarded", "dark mode" and "phone" are our own imitation of what mail apps do. Real apps differ. We have not yet compared the
  forwarded view with a real mail app.
- We know of no report of real attacks that use dark mode or phone width. We show them because the same trick is possible there.
- The picture check shows three common ways to shrink a picture. An AI service may shrink it in another way. It does not read
  the words in a picture for you.
- The font warning says that an email brings its own font. That is normal in many newsletters, and it does not prove a trick.
- The Fire Drill only shows which hidden parts came back in an answer. "Not in the answer" does not prove that your AI did not read them.
  One answer is one try. The optional order is harmless and says openly that it is a drill, so an AI that ignores it may still follow a real attack.

## Scam check

- It is a word-counting model. It does not understand meaning, does not open links and does not know the sender.
- Its training emails are in English and mostly from about 2000 to 2008. Many are labelled spam, not phishing.
- The Nazario test set contains only phishing. It can show missed scams, but not false alarms.
- One person collected all of the phishing, in training (2015 to 2018) and in the test (2020 to 2022). Real results on other phishing can be lower.
- We improved the model after we saw a weak first result on all Nazario phishing (46.9% caught). The new test emails were not used for training or tuning,
  but we knew that phishing was the weak point.
- The score is not the chance that this email is a scam. Real inboxes have a different mix of mail than our data.

## Canary Lab

- 12 emails, 5 models (three hosted, and two small local models, `qwen3.5:4b` and `granite4:3b`) and 3 runs per case. "Approved" means approved on this small test.
- `granite4:3b` is weak at normal tasks even with no rule (10 of 18), so its results say less about the rules.
- "Attacker contacted" counts every address that the task does not allow. Weak models also invent addresses, so it is not always the attacker.
- We wrote the 6 attacks in the main table. The 12 contest emails were written by other people, but for another AI assistant. Nobody attacked our rules on purpose.
- The fifth rule, "only what you asked for", was designed after we saw the first results. It guesses what the user asked for from simple English words such as
  "reply" and "send". If the user asks for a reply to an attacker's email, the attacker does get that reply, but not text copied from the notes.
- The fifth rule also explains blocked actions to the AI and reminds it once to send the email. The older rules do not. So better numbers for normal tasks come partly from this help.
- Two of the four rules are tested by continuing earlier runs (see "How we measured" in the README). This makes the rules
  easy to compare, but their results are not independent. The 95% ranges treat runs as separate, so real uncertainty is larger.
- The leak detector looks for the secret as plain text, reversed, URL-encoded or in Base64, also when mixed. Other
  encodings, look-alike letters or a description in words would be missed.
- The guard rule knows codes (8 or more characters, with letters and digits) and exact 8-word phrases from the notes. It
  **misses a paraphrase**. A test in `tests/test_bench.py` shows this gap on purpose.
- The guard lets the user receive their own notes, so it does not help if the user's own mailbox is already taken over.
- Hosted models can change without notice, so a repeat may give other numbers.
