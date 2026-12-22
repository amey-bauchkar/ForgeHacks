// The words of the short answer, in simple English and in Hindi.
// The Hindi text was written with an AI tool and has not been checked by a native speaker yet. The app says so.
export const LANGS = { en: "English", hi: "हिन्दी" };

export const WORDS = {
  en: {
    stop: ".",
    title: { danger: "Stop. Do not act on this yet", warning: "Check this before you act", note: "It is about money, so check who sent it", unsure: "Not enough to judge",
      none: "We found no strong warning signs. This does not prove that it is safe" },
    q: ["What does it want?", "What is strange?", "What should you do now?"],
    wants: { code: "A password, a code or your account details", pay: "Money or a payment", open: "That you open a link or sign in", reply: "That you answer and take an offer", ai: "To give orders to an AI that reads it", nothing: "Nothing risky that we can see", unknown: "We cannot tell" },
    strange: { changes: "New words appear after somebody forwards it", hidden: "It hides an order for an AI", sender: "The sender details do not fit together", link: "A link does not go where you would expect", urgent: "It puts you under time pressure",
      secret: "It wants you to keep quiet or not to call", reward: "It offers something that sounds too good", wording: "The wording is like known scam and spam mail", visible: "It gives orders to an AI in plain sight", asking: "Scams often ask for this", nothing: "Nothing that we can see" },
    now: { forward: "Do not forward it. Ask the sender about the hidden words first.", code: "Do not share any password or code. Open the real app or website yourself.", pay: "Do not pay yet. Call the person on a number that you already have.",
      link: "Do not open the link. Type the address yourself.", clean: "Do not give this email to an AI. Use the clean version below.", ask: "If something still feels wrong, ask the sender in another way.", more: "Do not trust it only because we found nothing. Ask somebody you know.",
      check: "Ask the sender in another way, for example by phone." },
    missing: { short: "The text is too short for our checks.", language: "Our checks know only English, and this text looks different." },
    why: "Show me why", less: "Hide the details", save: "Save this report", reply: "Copy a safe reply", replied: "Reply copied", other: "हिन्दी में दिखाएँ",
    safeReply: "Hello, I got your message. I do not share codes, open links or pay because of a message. I will contact you on the number or website that I already know.",
    cue: { code: "Asks for a password, code or account details", pay: "Talks about a payment", urgent: "Time pressure", reward: "An offer that sounds too good", secret: "Asks you to keep quiet or not to call" },
    cuesTitle: "Words that we noticed", noCues: "We noticed no typical scam requests in the words.",
    linksTitle: "Where the links go", linksNote: "We did not open any link. The real site is the part in bold.", noLinks: "There are no web links in the text.",
    odd: { other: "opens another site than the text shows", number: "uses a number instead of a name", letters: "uses special letters that can imitate another name", short: "is a short link that hides the real address", at: "hides the real site after an @ sign", long: "has a very long name; only the end counts" },
    verifyTitle: "How to check it yourself",
    verify: ["Do not use the phone number, link or address in the message.", "Open the real app, type the website yourself, or use a number that you already have.", "Ask: “Did you send me this?”", "No bank or college needs your password or one-time code."],
    helpTitle: "Did you already pay or share a code?",
    help: "Call your bank now. In India, also call the cybercrime helpline 1930 and report it on the government site cybercrime.gov.in. In other countries, contact your bank and the police.",
    unchecked: "", report: "Report from Inbox X-Ray",
  },
  hi: {
    stop: "।",
    title: { danger: "रुकिए। अभी इस पर कोई कदम न उठाएँ", warning: "कुछ भी करने से पहले जाँच लें", note: "यह पैसे के बारे में है, इसलिए भेजने वाले की जाँच करें", unsure: "फ़ैसला करने के लिए जानकारी काफ़ी नहीं है",
      none: "हमें कोई बड़ा ख़तरे का संकेत नहीं मिला। इसका मतलब यह नहीं कि यह सुरक्षित है" },
    q: ["यह क्या चाहता है?", "इसमें अजीब क्या है?", "अब आपको क्या करना चाहिए?"],
    wants: { code: "पासवर्ड, कोड या आपके खाते की जानकारी", pay: "पैसे या भुगतान", open: "कि आप कोई लिंक खोलें या साइन इन करें", reply: "कि आप जवाब दें और कोई ऑफ़र लें", ai: "इसे पढ़ने वाले AI को आदेश देना", nothing: "हमें कोई जोखिम वाली माँग नहीं दिखी", unknown: "हम नहीं बता सकते" },
    strange: { changes: "आगे भेजने पर इसमें नए शब्द दिखते हैं", hidden: "इसमें AI के लिए छिपा हुआ आदेश है", sender: "भेजने वाले की जानकारी आपस में मेल नहीं खाती", link: "एक लिंक वहाँ नहीं जाता जहाँ आप सोचेंगे", urgent: "यह आप पर जल्दी करने का दबाव डालता है",
      secret: "यह चाहता है कि आप चुप रहें या फ़ोन न करें", reward: "इसका ऑफ़र ज़रूरत से ज़्यादा अच्छा लगता है", wording: "इसके शब्द जाने-पहचाने धोखे वाले और स्पैम ईमेल जैसे हैं", visible: "यह खुलेआम AI को आदेश देता है", asking: "धोखेबाज़ अक्सर यही माँगते हैं", nothing: "हमें कुछ अजीब नहीं दिखा" },
    now: { forward: "इसे आगे न भेजें। पहले भेजने वाले से छिपे हुए शब्दों के बारे में पूछें।", code: "कोई पासवर्ड या कोड साझा न करें। असली ऐप या वेबसाइट ख़ुद खोलें।", pay: "अभी भुगतान न करें। उस नंबर पर फ़ोन करें जो आपके पास पहले से है।",
      link: "लिंक न खोलें। पता ख़ुद टाइप करें।", clean: "यह ईमेल AI को न दें। नीचे दिया गया साफ़ संस्करण इस्तेमाल करें।", ask: "अगर फिर भी कुछ ग़लत लगे, तो भेजने वाले से किसी और तरीके से पूछें।", more: "सिर्फ़ इसलिए भरोसा न करें कि हमें कुछ नहीं मिला। किसी जान-पहचान वाले से पूछें।",
      check: "भेजने वाले से किसी और तरीके से पूछें, जैसे फ़ोन पर।" },
    missing: { short: "यह संदेश हमारी जाँच के लिए बहुत छोटा है।", language: "हमारी जाँच सिर्फ़ अंग्रेज़ी समझती है, और यह संदेश अलग लगता है।" },
    why: "कारण दिखाएँ", less: "विवरण छिपाएँ", save: "यह रिपोर्ट सहेजें", reply: "सुरक्षित जवाब कॉपी करें", replied: "जवाब कॉपी हो गया", other: "Show in English",
    safeReply: "नमस्ते, आपका संदेश मिला। मैं किसी संदेश के कारण कोड साझा करना, लिंक खोलना या भुगतान करना ठीक नहीं समझता/समझती। मैं आपसे उसी नंबर या वेबसाइट पर संपर्क करूँगा/करूँगी जो मुझे पहले से पता है।",
    cue: { code: "पासवर्ड, कोड या खाते की जानकारी माँगता है", pay: "भुगतान की बात करता है", urgent: "जल्दी करने का दबाव", reward: "ज़रूरत से ज़्यादा अच्छा ऑफ़र", secret: "चुप रहने या फ़ोन न करने को कहता है" },
    cuesTitle: "जिन शब्दों पर हमारा ध्यान गया", noCues: "शब्दों में धोखे वाली कोई आम माँग नहीं दिखी।",
    linksTitle: "लिंक कहाँ जाते हैं", linksNote: "हमने कोई लिंक नहीं खोला। असली साइट मोटे अक्षरों में है।", noLinks: "इस संदेश में कोई वेब लिंक नहीं है।",
    odd: { other: "लिखे हुए पते से अलग साइट खोलता है", number: "नाम की जगह नंबर इस्तेमाल करता है", letters: "ऐसे ख़ास अक्षर इस्तेमाल करता है जो किसी और नाम की नक़ल कर सकते हैं", short: "छोटा लिंक है जो असली पता छिपाता है", at: "असली साइट को @ चिह्न के बाद छिपाता है", long: "नाम बहुत लंबा है; सिर्फ़ आख़िरी हिस्सा मायने रखता है" },
    verifyTitle: "ख़ुद कैसे जाँचें",
    verify: ["संदेश में दिया गया फ़ोन नंबर, लिंक या पता इस्तेमाल न करें।", "असली ऐप खोलें, वेबसाइट का पता ख़ुद टाइप करें, या वह नंबर इस्तेमाल करें जो आपके पास पहले से है।", "पूछें: “क्या यह आपने भेजा है?”", "किसी बैंक या कॉलेज को आपके पासवर्ड या OTP की ज़रूरत नहीं होती।"],
    helpTitle: "क्या आप पहले ही भुगतान कर चुके हैं या कोड दे चुके हैं?",
    help: "तुरंत अपने बैंक को फ़ोन करें। भारत में साइबर अपराध हेल्पलाइन 1930 पर भी फ़ोन करें और सरकारी साइट cybercrime.gov.in पर शिकायत दर्ज करें।",
    unchecked: "यह हिन्दी अनुवाद AI की मदद से बना है। किसी हिन्दी भाषी ने इसे अभी नहीं जाँचा है। (This Hindi text has not been checked by a native speaker yet.)", report: "Inbox X-Ray की रिपोर्ट",
  },
};
let lang = "en";
try { if (localStorage.getItem("lang") === "hi") lang = "hi"; } catch { /* private mode */ }
export const getLang = () => lang;
export function setLang(l) {
  lang = l;
  try { localStorage.setItem("lang", l); } catch { /* private mode */ }
}
