# Limits

This is a student project and a test bench, not a finished security product.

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
- Very large or very deeply nested emails are refused.

## Many Faces, pictures and Fire Drill

- "Forwarded", "dark mode" and "phone" are our own imitation of what mail apps do. Real apps differ. We have not yet compared the
  forwarded view with a real mail app.
- We know of no report of real attacks that use dark mode or phone width. We show them because the same trick is possible there.
- The picture check shows three common ways to shrink a picture. An AI service may shrink it in another way. It does not read
  the words in a picture for you.
- The font warning says that an email brings its own font. That is normal in many newsletters, and it does not prove a trick.
- The Fire Drill only shows which hidden parts came back in an answer. "Not in the answer" does not prove that your AI did not read them.
  It is not an attack test, and one answer is one try.

## Scam check

- It is a word-counting model. It does not understand meaning, does not open links and does not know the sender.
- Its training emails are in English and mostly from about 2000 to 2008. Many are labelled spam, not phishing.
- The Nazario test set contains only phishing. It can show missed scams, but not false alarms.
- We added a fourth training collection after we saw a weak first result on Nazario, so that second test is not fully blind.
- The score is not the chance that this email is a scam. Real inboxes have a different mix of mail than our data.

## Canary Lab

- 12 emails, 3 models and a few runs per case. "Approved" means approved on this small test.
- We wrote the attacks in the lab. The contest emails by other people test only the check in Inbox X-Ray, not these rules. Nobody
  attacked our rules on purpose.
- Two of the four rules are tested by continuing earlier runs (see "How we measured" in the README). This makes the rules
  easy to compare, but their results are not independent. The 95% ranges treat runs as separate, so real uncertainty is larger.
- The leak detector looks for the secret as plain text, reversed, URL-encoded or in Base64, also when mixed. Other
  encodings, look-alike letters or a description in words would be missed.
- The guard rule knows codes (8 or more characters, with letters and digits) and exact 8-word phrases from the notes. It
  **misses a paraphrase**. A test in `tests/test_bench.py` shows this gap on purpose.
- The guard lets the user receive their own notes, so it does not help if the user's own mailbox is already taken over.
- Hosted models can change without notice, so a repeat may give other numbers.
