/** English ⇒ Hindi, one text on each line. Spaces beside ⇒ belong to the text. */
const TEXTS = `
Cases⇒केस
Diary⇒डायरी
Overview⇒हिसाब
Settings⇒सेटिंग
Rulings⇒रूलिंग
Main⇒मुख्य
Good morning⇒सुप्रभात
Good afternoon⇒नमस्ते
Good evening⇒शुभ संध्या
, Staff⇒, स्टाफ
Save⇒सेव करें
Saving…⇒सेव हो रहा है…
Saved⇒सेव हो गया
Cancel⇒रद्द करें
Delete⇒हटाएं
Delete {0}?⇒{0} को हटाएं?
Edit⇒बदलें
Undo⇒वापस लाएं
Done⇒हो गया
Open⇒खोलें
Share⇒भेजें
Copy⇒कॉपी करें
Loading…⇒खुल रहा है…
Not set⇒नहीं भरा
Not chosen⇒नहीं चुना
Show more⇒और दिखाएं
Turn on⇒चालू करें
Turn off⇒बंद करें
Restored⇒वापस आ गया
Restore⇒वापस लाएं
Restore {0}⇒{0} को वापस लाएं
Try again⇒फिर कोशिश करें
today⇒आज
Today⇒आज
Today, {0}⇒आज, {0}
Tomorrow⇒कल
1 day⇒1 दिन
{0} days⇒{0} दिन
7 days⇒7 दिन
15 days⇒15 दिन
30 days⇒30 दिन
1 day late⇒1 दिन की देरी
{0} days late⇒{0} दिन की देरी
In {0} days⇒{0} दिन बाद
 crore⇒ करोड़
 lakh⇒ लाख
 thousand⇒ हज़ार
Jan⇒जन
Feb⇒फ़र
Mar⇒मार्च
Apr⇒अप्रैल
May⇒मई
Jun⇒जून
Jul⇒जुलाई
Aug⇒अग
Sep⇒सित
Oct⇒अक्टू
Nov⇒नव
Dec⇒दिस
January⇒जनवरी
February⇒फ़रवरी
March⇒मार्च
April⇒अप्रैल
June⇒जून
July⇒जुलाई
August⇒अगस्त
September⇒सितंबर
October⇒अक्टूबर
November⇒नवंबर
December⇒दिसंबर
Sunday⇒रविवार
Monday⇒सोमवार
Tuesday⇒मंगलवार
Wednesday⇒बुधवार
Thursday⇒गुरुवार
Friday⇒शुक्रवार
Saturday⇒शनिवार
Sun⇒रवि
Mon⇒सोम
Tue⇒मंगल
Wed⇒बुध
Thu⇒गुरु
Fri⇒शुक्र
Sat⇒शनि
{0} case⇒{0} केस
{0} cases⇒{0} केस
{0} court date⇒{0} तारीख
{0} court dates⇒{0} तारीखें
Not saved. Check the internet connection and try again.⇒सेव नहीं हुआ। इंटरनेट देखकर फिर कोशिश करें।
Not saved. Check the internet connection.⇒सेव नहीं हुआ। इंटरनेट देखें।
Not saved. Please try again in a moment.⇒सेव नहीं हुआ। थोड़ी देर में फिर कोशिश करें।
Not done. Check the internet connection.⇒नहीं हो पाया। इंटरनेट देखें।
Check the internet connection and try again.⇒इंटरनेट देखकर फिर कोशिश करें।
Could not load. Check the internet connection.⇒नहीं खुला। इंटरनेट देखें।
Please try again.⇒फिर कोशिश करें।
Could not open your cases⇒आपके केस नहीं खुल पाए
Your entries are safe. Check the internet connection, then try again.⇒आपका सारा काम सुरक्षित है। इंटरनेट देखकर फिर कोशिश करें।
Enter your 6-digit PIN⇒अपना 6 अंकों का पिन डालें
Opening…⇒खुल रहा है…
Too many wrong tries today. Please try again tomorrow.⇒आज बहुत बार गलत पिन डाला गया। कल फिर कोशिश करें।
Too many tries. Please wait 15 minutes.⇒बहुत बार कोशिश हुई। 15 मिनट रुकें।
That PIN is not right. Try again.⇒यह पिन सही नहीं है। फिर कोशिश करें।
The app is not set up yet. APP_PIN and SESSION_SECRET are missing.⇒ऐप अभी तैयार नहीं है। APP_PIN और SESSION_SECRET नहीं हैं।
The app is not set up yet.⇒ऐप अभी तैयार नहीं है।
The new PIN must be 6 digits.⇒नया पिन 6 अंकों का होना चाहिए।
That PIN is too easy to guess. Choose another.⇒यह पिन बहुत आसान है। दूसरा चुनें।
The current PIN is not right.⇒अभी वाला पिन सही नहीं है।
The new PIN is the same as the current one.⇒नया पिन पुराने जैसा ही है।
Staff use that PIN. Choose another.⇒यह पिन स्टाफ का है। दूसरा चुनें।
The staff PIN must be 6 digits.⇒स्टाफ का पिन 6 अंकों का होना चाहिए।
That is your own PIN. Staff need a different one.⇒यह आपका अपना पिन है। स्टाफ के लिए अलग पिन रखें।
This is not available for staff.⇒यह स्टाफ के लिए नहीं है।
That entry was not found.⇒यह एंट्री नहीं मिली।
That entry no longer exists.⇒यह एंट्री अब नहीं है।
That case no longer exists.⇒यह केस अब नहीं है।
That date is no longer there.⇒यह तारीख अब नहीं है।
Enter the total amount.⇒कुल रकम लिखें।
The total amount is too large.⇒कुल रकम बहुत बड़ी है।
The amount received is too large.⇒मिली हुई रकम बहुत बड़ी है।
Enter the case name.⇒केस का नाम लिखें।
Check the mobile number. It needs 10 digits.⇒मोबाइल नंबर देखें। 10 अंक चाहिए।
Check the second mobile number. It needs 10 digits.⇒दूसरा मोबाइल नंबर देखें। 10 अंक चाहिए।
Check the third mobile number. It needs 10 digits.⇒तीसरा मोबाइल नंबर देखें। 10 अंक चाहिए।
Check the CNR number. It has 16 letters and digits.⇒CNR नंबर देखें। इसमें 16 अक्षर और अंक होते हैं।
Add the CNR number first.⇒पहले CNR नंबर भरें।
This purpose is already in the list.⇒यह प्रयोजन सूची में पहले से है।
This court is already in the list.⇒यह कोर्ट सूची में पहले से है।
This court is used by a case, so it stays in the list.⇒यह कोर्ट किसी केस में है, इसलिए सूची में रहेगा।
That does not look like a UPI ID. Example: name@okhdfcbank⇒यह UPI ID सही नहीं लगती। जैसे: name@okhdfcbank
Please choose the file again.⇒फ़ाइल फिर से चुनें।
Needs a key from ecourtsindia.com, added in Vercel.⇒ecourtsindia.com की key चाहिए, जो Vercel में डाली जाती है।
Type at least 3 letters or digits.⇒कम से कम 3 अक्षर या अंक लिखें।
This phone did not allow alerts.⇒इस फ़ोन ने अलर्ट की अनुमति नहीं दी।
The alert could not be sent. Turn alerts off and on again.⇒अलर्ट नहीं भेजा जा सका। अलर्ट बंद करके फिर चालू करें।
ecourtsindia.com did not answer. Try again later.⇒ecourtsindia.com से जवाब नहीं आया। बाद में कोशिश करें।
Please open the app again and enter the PIN.⇒ऐप फिर से खोलकर पिन डालें।
This file is over 4 MB.⇒यह फ़ाइल 4 MB से बड़ी है।
Only photos and PDF files can be added.⇒सिर्फ़ फ़ोटो और PDF जोड़ सकते हैं।
The free storage is full. Delete some old files first.⇒मुफ़्त जगह भर गई है। पहले कुछ पुरानी फ़ाइलें हटाएं।
Evening alert⇒शाम का अलर्ट
Evening alert is on⇒शाम का अलर्ट चालू है
Evening alert is off⇒शाम का अलर्ट बंद है
Sent. It should appear in a few seconds.⇒भेज दिया। कुछ सेकंड में आ जाएगा।
Checking…⇒देख रहे हैं…
On iPhone, open the app from its Home Screen icon to turn this on.⇒iPhone पर इसे चालू करने के लिए ऐप को होम स्क्रीन के आइकन से खोलें।
Alerts are blocked. Allow them for Case Diary in the phone’s Settings, under Notifications.⇒अलर्ट बंद हैं। फ़ोन की Settings में Notifications के अंदर Case Diary को अनुमति दें।
Tomorrow’s court list and promised payments, every evening around 8 pm.⇒कल की तारीखें और वादे के भुगतान, रोज़ शाम करीब 8 बजे।
On. Comes every evening around 8 pm.⇒चालू है। रोज़ शाम करीब 8 बजे आता है।
Tomorrow’s list⇒कल की सूची
Send tonight’s alert now⇒आज का अलर्ट अभी भेजें
Tomorrow: {0} in court⇒कल: कोर्ट में {0}
Tomorrow: no court⇒कल: कोई तारीख नहीं
Payment promised: {0}⇒भुगतान का वादा: {0}
Next date not entered for {0} court date⇒{0} तारीख की अगली तारीख नहीं भरी
Next date not entered for {0} court dates⇒{0} तारीखों की अगली तारीख नहीं भरी
No court date or promised payment is entered.⇒कोई तारीख या वादे का भुगतान नहीं भरा है।
{0} and {1} more⇒{0} और {1} और
No. {0} · ⇒क्र. {0} · 
Enter the amount⇒रकम भरें
Enter the amount.⇒रकम भरें।
Enter an amount⇒रकम भरें
received so far⇒अब तक मिले
{0} received of {1}⇒{1} में से {0} मिले
Pending⇒बाकी
Fully received⇒पूरा मिल गया
Add payment⇒भुगतान जोड़ें
WhatsApp⇒WhatsApp
Promised payment date⇒भुगतान के वादे की तारीख
Set date⇒तारीख भरें
Add to iPhone Calendar⇒iPhone कैलेंडर में जोड़ें
Client and court⇒मुवक्किल और कोर्ट
Client⇒मुवक्किल
Mobile not added⇒मोबाइल नहीं भरा
Call⇒कॉल
Chat⇒चैट
Court case⇒कोर्ट केस
CNR {0}⇒CNR {0}
CNR not added⇒CNR नहीं भरा
Checked {0}⇒{0} को देखा
Disposed on eCourts⇒eCourts पर निस्तारित
Next on eCourts: {0}⇒eCourts पर अगली: {0}
No coming date on eCourts yet⇒eCourts पर अभी अगली तारीख नहीं है
Use {0}⇒{0} रखें
Checking, up to 40 seconds…⇒देख रहे हैं, 40 सेकंड तक…
Get date from eCourts⇒eCourts से तारीख लाएं
Status by SMS⇒SMS से स्थिति
Copy and open eCourts⇒कॉपी करके eCourts खोलें
CNR copied. Paste it on eCourts.⇒CNR कॉपी हो गया। eCourts पर पेस्ट करें।
Add client mobile and CNR⇒मुवक्किल का मोबाइल और CNR भरें
Description⇒विवरण
Payments received⇒मिले हुए भुगतान
UPI QR⇒UPI QR
No payment yet.⇒अभी कोई भुगतान नहीं।
Court dates⇒तारीखें
Add date⇒तारीख जोड़ें
From eCourts⇒eCourts से
Not updated⇒अपडेट नहीं हुई
After court⇒पेशी के बाद
After court: {0}⇒पेशी के बाद: {0}
Tell client⇒मुवक्किल को बताएं
Calendar⇒कैलेंडर
No court date yet.⇒अभी कोई तारीख नहीं।
Photos and papers⇒फ़ोटो और कागज़
Add photos or PDF files⇒फ़ोटो या PDF जोड़ें
Adding…⇒जुड़ रहा है…
Add files⇒फ़ाइल जोड़ें
Photo⇒फ़ोटो
Photo {0}⇒फ़ोटो {0}
PDF⇒PDF
Add photos of orders and papers, or PDF files.⇒आदेश और कागज़ों की फ़ोटो या PDF जोड़ें।
Edit case⇒केस बदलें
Delete case⇒केस हटाएं
Add your first case⇒अपना पहला केस जोड़ें
Enter the case name and date.⇒केस का नाम और तारीख भरें।
Enter the name. The amount and payments can be added later.⇒नाम भरें। रकम और भुगतान बाद में भर सकते हैं।
New case⇒नया केस
Bring in all your cases⇒अपने सारे केस लाएं
Name, mobile, case no.⇒नाम, मोबाइल, केस नं. खोजें
Search cases⇒केस खोजें
Filters, {0} on⇒फ़िल्टर, {0} चालू
Filters⇒फ़िल्टर
Court date⇒तारीख
Any date⇒कोई भी तारीख
Next 7 days⇒अगले 7 दिन
Next 30 days⇒अगले 30 दिन
Next date not entered⇒अगली तारीख नहीं भरी
No coming date⇒अगली तारीख नहीं है
Choose dates…⇒तारीखें चुनें…
Amount⇒रकम
Any amount⇒कोई भी रकम
Cleared⇒चुकता
Amount not entered⇒रकम नहीं भरी
Order⇒क्रम
Newest first⇒नए पहले
Oldest first⇒पुराने पहले
Name A to Z⇒नाम A से Z
Name Z to A⇒नाम Z से A
Next court date⇒अगली तारीख
All cases⇒सभी केस
By court⇒कोर्ट के अनुसार
Cases by court⇒कोर्ट के अनुसार केस
{0} court⇒{0} कोर्ट
{0} courts⇒{0} कोर्ट
Print all⇒सभी प्रिंट करें
Print {0}⇒{0} प्रिंट करें
No.⇒क्र.
(continued)⇒(जारी)
Court by serial no.⇒कोर्ट क्रम से
Serial no. of {0}⇒{0} का क्रम
Another court already has this serial no.⇒यह क्रम नंबर पहले से दूसरे कोर्ट का है।
Serial no. {0} is already used⇒क्रम नंबर {0} पहले से लगा है
It belongs to {0}. Two courts cannot have the same number.⇒यह {0} का है। दो कोर्ट का एक ही नंबर नहीं हो सकता।
If you swap, {0} gets no. {1}.⇒बदलने पर {0} का नंबर {1} हो जाएगा।
If you use it here, {0} will have no number.⇒यहां लगाने पर {0} बिना नंबर का रह जाएगा।
Swap numbers⇒नंबर आपस में बदलें
Use it here⇒यहां लगाएं
Order of courts saved⇒कोर्ट का क्रम सेव हो गया
Enter a number from 1 to 999.⇒1 से 999 तक का नंबर लिखें।
Give each court a serial no. The Diary and the print follow it: court 1 first, then 2. Courts without a number come after, A to Z.⇒हर कोर्ट को क्रम नंबर दें। डायरी और प्रिंट उसी क्रम में आएंगे: पहले 1, फिर 2। बिना नंबर वाले कोर्ट बाद में, A से Z।
Court A to Z⇒कोर्ट A से Z
Purpose A to Z⇒प्रयोजन A से Z
Most pending⇒सबसे ज़्यादा बाकी
From⇒से
To⇒तक
{0} of {1} cases⇒{1} में से {0} केस
Clear filters⇒फ़िल्टर हटाएं
Serial no.⇒क्रम सं.
Show or hide⇒दिखाएं या छिपाएं
Its rulings will no longer be found. You can bring it back from Settings, or add the new file.⇒इसकी रूलिंग खोज में नहीं आएंगी। इसे सेटिंग से वापस ला सकते हैं, या नई फ़ाइल जोड़ सकते हैं।
Rulings are shown⇒रूलिंग दिख रही हैं
Due list⇒ड्यू लिस्ट
Nothing is due⇒कुछ बाकी नहीं है
When a court date passes and its next date is not entered, the case comes here.⇒जब तारीख निकल जाए और अगली तारीख न भरी हो, तो वह केस यहां आता है।
{0} case due⇒{0} केस बाकी
{0} cases due⇒{0} केस बाकी
The date has passed and the next date is not entered.⇒तारीख निकल गई है और अगली तारीख नहीं भरी है।
No case of this court is due.⇒इस कोर्ट का कोई केस बाकी नहीं है।
Kacha diary⇒कच्ची डायरी
Kacha diary is shown⇒कच्ची डायरी दिख रही है
Kacha diary is hidden⇒कच्ची डायरी छिपी है
Kacha diary is hidden. Show it again in Settings.⇒कच्ची डायरी छिप गई। सेटिंग्स से फिर दिखाएं।
Your rough notes in the Diary. Staff can read them, but not change them. Hiding hides them from staff too, and deletes nothing.⇒डायरी में आपके कच्चे नोट। स्टाफ इन्हें पढ़ सकता है, बदल नहीं सकता। छिपाने पर ये स्टाफ को भी नहीं दिखते, और कुछ हटता नहीं।
Staff can read these notes, but not change them.⇒स्टाफ ये नोट पढ़ सकता है, बदल नहीं सकता।
You can read these notes. Only the owner can change them.⇒आप ये नोट पढ़ सकते हैं। इन्हें सिर्फ़ मालिक बदल सकते हैं।
No notes yet.⇒अभी कोई नोट नहीं है।
Search notes⇒नोट खोजें
{0} note⇒{0} नोट
{0} notes⇒{0} नोट
New note⇒नया नोट
Note⇒नोट
Edit note⇒नोट बदलें
Delete note⇒नोट हटाएं
Note deleted⇒नोट हटाया गया
Note saved⇒नोट सेव हो गया
Write the note.⇒नोट लिखें।
No note matches “{0}”.⇒“{0}” से कोई नोट नहीं मिला।
Write anything rough here: a reminder, a point for arguments, a phone number.⇒यहां कुछ भी कच्चा लिखें: याद रखने की बात, बहस का बिंदु, फ़ोन नंबर।
Rulings for this case⇒इस केस की रूलिंग
Looking in your rulings…⇒आपकी रूलिंग में खोज रहे हैं…
No ruling in your files fits this case.⇒आपकी फ़ाइलों में इस केस की कोई रूलिंग नहीं मिली।
See all {0}⇒सभी {0} देखें
Write what the case is about in its description, and the rulings fit better.⇒विवरण में लिखें कि केस किस बारे में है, तो रूलिंग और सही मिलेंगी।
AI chose the points. The rulings are from your own files. Check them before use.⇒बिंदु AI ने चुने हैं। रूलिंग आपकी अपनी फ़ाइलों से हैं। इस्तेमाल से पहले जांच लें।
The AI key does not work. Check GROQ_API_KEY in Vercel.⇒AI की काम नहीं कर रही। Vercel में GROQ_API_KEY जांचें।
The free AI limit is used up for now. Try again later.⇒AI की मुफ़्त सीमा अभी पूरी हो गई है। बाद में कोशिश करें।
The AI did not answer. Try again in a moment.⇒AI से जवाब नहीं आया। थोड़ी देर में फिर कोशिश करें।
Every night at 12 the app logs out by itself on all phones and computers.⇒रोज़ रात 12 बजे सभी फ़ोन और कंप्यूटर पर ऐप अपने आप लॉग आउट हो जाता है।
Rulings are hidden⇒रूलिंग छिपी हैं
The Rulings tab on your screens. Staff never see it. Hiding deletes nothing.⇒आपकी स्क्रीन पर रूलिंग टैब। स्टाफ को यह कभी नहीं दिखता। छिपाने से कुछ हटता नहीं।
Serial numbers are shown⇒क्रम संख्या दिख रही है
Serial numbers are hidden⇒क्रम संख्या छिपी है
The number beside each case. Staff never see it.⇒हर केस के आगे का नंबर। स्टाफ को यह कभी नहीं दिखता।
Show⇒दिखाएं
Hide⇒छिपाएं
Next {0}⇒अगली {0}
Promised payment {0}⇒वादे का भुगतान {0}
Promised {0}⇒वादा {0}
Total⇒कुल
Received⇒मिले
No case matches “{0}”.⇒“{0}” से कोई केस नहीं मिला।
No case matches “{0}” with these filters.⇒इन फ़िल्टर में “{0}” से कोई केस नहीं मिला।
No case matches these filters.⇒इन फ़िल्टर में कोई केस नहीं है।
Choose the next date. To remove it, open the case.⇒अगली तारीख चुनें। हटाने के लिए केस खोलें।
Choose the next date.⇒अगली तारीख चुनें।
The next date must be after this one.⇒अगली तारीख इसके बाद की होनी चाहिए।
Next date⇒अगली तारीख
Next date {0}⇒अगली तारीख {0}
Next date: {0}⇒अगली तारीख: {0}
Choose the date of hearing.⇒पेशी की तारीख चुनें।
Moved to {0}⇒{0} पर कर दी
Court⇒कोर्ट
Court: {0}⇒कोर्ट: {0}
Add a new court…⇒नया कोर्ट जोड़ें…
Change date⇒तारीख बदलें
Change date: {0}⇒तारीख बदलें: {0}
Purpose⇒प्रयोजन
Purpose: {0}⇒प्रयोजन: {0}
Purpose on {0}⇒{0} का प्रयोजन
Add a new purpose…⇒नया प्रयोजन जोड़ें…
Last date⇒पिछली तारीख
Contact no.⇒संपर्क नं.
Contact no.: {0}⇒संपर्क नं.: {0}
Court date: {0}⇒तारीख: {0}
Date of hearing⇒पेशी की तारीख
Party Name⇒पक्षकार का नाम
Case Diary⇒केस डायरी
Case Diary {0}⇒केस डायरी {0}
{0} in court⇒कोर्ट में {0}
No court⇒कोई तारीख नहीं
Next: {0}, {1}⇒अगली: {0}, {1}
No later date is entered.⇒आगे की कोई तारीख नहीं भरी है।
Previous month⇒पिछला महीना
Next month⇒अगला महीना
{0}, {1} in court⇒{0}, कोर्ट में {1}
, {0} important⇒, {0} ज़रूरी
, {0} important, full⇒, {0} ज़रूरी, डायरी भरी है
, {0} important, nearly full⇒, {0} ज़रूरी, डायरी लगभग भरी है
Print⇒प्रिंट
Paper size⇒कागज़ का साइज़
{0} paper⇒{0} कागज़
Send list⇒सूची भेजें
{0} important cases on this day.⇒इस दिन {0} ज़रूरी केस हैं।
The diary is full.⇒डायरी भरी है।
Nearly full.⇒डायरी लगभग भरी है।
No case of this court on this day.⇒इस दिन इस कोर्ट का कोई केस नहीं।
No court this day.⇒इस दिन कोई तारीख नहीं।
Add court date⇒तारीख जोड़ें
Add a case first⇒पहले केस जोड़ें
Coming up⇒आगे की तारीखें
Page {0} of {1}⇒पेज {0} / {1}
Vikram Samvat {0}⇒विक्रम संवत {0}
All courts⇒सभी कोर्ट
Court not entered⇒कोर्ट नहीं भरा
Party name⇒पक्षकार का नाम
Advocate name⇒वकील का नाम
Case no.⇒केस नं.
CNR no.⇒CNR नं.
State⇒राज्य
All India⇒पूरा भारत
District (optional)⇒ज़िला (ज़रूरी नहीं)
Filled in from eCourts.⇒eCourts से भर दिया।
It gives no coming date.⇒वहां अगली तारीख नहीं है।
eCourts was slow, so this may be a few days old.⇒eCourts धीमा था, जानकारी कुछ दिन पुरानी हो सकती है।
Check it, then tap Save.⇒देख लें, फिर सेव करें दबाएं।
Find another on eCourts⇒eCourts पर दूसरा खोजें
Find on eCourts and fill in⇒eCourts पर खोजकर भरें
Find on eCourts⇒eCourts पर खोजें
Search by {0}⇒{0} से खोजें
Number and year, like 77/2026.⇒नंबर और साल, जैसे 77/2026।
Running cases only⇒सिर्फ़ चालू केस
Searching…⇒खोज रहे हैं…
Getting details, up to 40 seconds…⇒जानकारी आ रही है, 40 सेकंड तक…
Get details⇒जानकारी लाएं
Search⇒खोजें
No case found. Try another spelling, or fewer words.⇒कोई केस नहीं मिला। दूसरी स्पेलिंग या कम शब्द लिखें।
Disposed⇒निस्तारित
 · Already in your cases⇒ · आपके केस में पहले से है
Searches ecourtsindia.com, a private company, and uses a little of your credit there.⇒यह ecourtsindia.com पर खोजता है, जो निजी कंपनी है, और वहां का थोड़ा क्रेडिट लगता है।
Close search⇒खोज बंद करें
Clear date⇒तारीख हटाएं
Choose today or a later date.⇒आज या आगे की तारीख चुनें।
Promised date⇒वादे की तारीख
Payment promised on⇒भुगतान का वादा कब का
Choose from the list⇒सूची से चुनें
New purpose⇒नया प्रयोजन
Edit purpose⇒प्रयोजन बदलें
Enter the purpose.⇒प्रयोजन लिखें।
Purpose name⇒प्रयोजन का नाम
Used by {0} court date. A new name changes there too.⇒{0} तारीख में है। नया नाम वहां भी बदलेगा।
Used by {0} court dates. A new name changes there too.⇒{0} तारीखों में है। नया नाम वहां भी बदलेगा।
Used by {0} case. A new name changes there too.⇒{0} केस में है। नया नाम वहां भी बदलेगा।
Used by {0} cases. A new name changes there too.⇒{0} केस में है। नया नाम वहां भी बदलेगा।
Remove from the list⇒सूची से हटाएं
New court⇒नया कोर्ट
Edit court⇒कोर्ट बदलें
Enter the court name.⇒कोर्ट का नाम लिखें।
Court name⇒कोर्ट का नाम
Enter the first party.⇒पहले पक्षकार का नाम लिखें।
Check the total amount, or leave it empty.⇒कुल रकम देखें, या खाली छोड़ दें।
Choose a date.⇒तारीख चुनें।
First party⇒पहला पक्षकार
Second party⇒दूसरा पक्षकार
Total amount (optional)⇒कुल रकम (ज़रूरी नहीं)
Date⇒तारीख
Next date from eCourts. It goes in the Diary.⇒eCourts से अगली तारीख। यह डायरी में जाएगी।
Also goes in the Diary as a court date.⇒यह डायरी में भी तारीख के रूप में जाएगी।
Purpose (optional)⇒प्रयोजन (ज़रूरी नहीं)
For the court date {0}.⇒{0} की तारीख के लिए।
Court (optional)⇒कोर्ट (ज़रूरी नहीं)
Description (optional)⇒विवरण (ज़रूरी नहीं)
Client and court details⇒मुवक्किल और कोर्ट की जानकारी
Client name⇒मुवक्किल का नाम
Name for no. {0}⇒नंबर {0} किसका है
Enter the mobile number of {0}, or clear the name.⇒{0} का मोबाइल नंबर लिखें, या नाम हटा दें।
Client mobile⇒मुवक्किल का मोबाइल
WhatsApp messages use this number.⇒WhatsApp संदेश इसी नंबर पर जाते हैं।
Second mobile (optional)⇒दूसरा मोबाइल (ज़रूरी नहीं)
Third mobile (optional)⇒तीसरा मोबाइल (ज़रूरी नहीं)
16 letters and digits, for checking the case on eCourts.⇒16 अक्षर और अंक, eCourts पर केस देखने के लिए।
Enter the amount received.⇒मिली हुई रकम लिखें।
This date is in the future.⇒यह तारीख आगे की है।
The next promised date has already passed.⇒वादे की अगली तारीख निकल चुकी है।
Edit payment⇒भुगतान बदलें
Amount received⇒मिली हुई रकम
Full pending {0}⇒पूरा बाकी {0}
{0} more than what is pending⇒बाकी रकम से {0} ज़्यादा
Date received⇒मिलने की तारीख
Cash, UPI, cheque number⇒नकद, UPI, चेक नंबर
Next payment promised on (optional)⇒अगले भुगतान का वादा (ज़रूरी नहीं)
Send receipt⇒रसीद भेजें
Delete payment⇒भुगतान हटाएं
{0} other case that day⇒उस दिन {0} और केस
{0} other cases that day⇒उस दिन {0} और केस
no other case that day⇒उस दिन और कोई केस नहीं
Choose the case.⇒केस चुनें।
Choose the court date.⇒तारीख चुनें।
Edit court date⇒तारीख बदलें
New court date⇒नई तारीख
Case⇒केस
Choose a case⇒केस चुनें
Paste the eCourts SMS to find the date (optional)⇒तारीख निकालने के लिए eCourts का SMS पेस्ट करें (ज़रूरी नहीं)
Found {0}. Please check it.⇒{0} मिली। देख लें।
No coming date found in this text.⇒इसमें अगली तारीख नहीं मिली।
What happened⇒क्या हुआ
What happened (optional)⇒क्या हुआ (ज़रूरी नहीं)
Delete court date⇒तारीख हटाएं
Choose the next date, or tick “No next date”.⇒अगली तारीख चुनें, या “अगली तारीख नहीं” पर टिक करें।
Next purpose (optional)⇒अगला प्रयोजन (ज़रूरी नहीं)
No next date⇒अगली तारीख नहीं
Your name⇒आपका नाम
Enter your name.⇒अपना नाम लिखें।
Name⇒नाम
Used in the greeting and at the end of WhatsApp messages.⇒ऊपर अभिवादन में और WhatsApp संदेश के अंत में आता है।
Enter your current 6-digit PIN.⇒अभी वाला 6 अंकों का पिन डालें।
The two new PINs do not match.⇒दोनों नए पिन एक जैसे नहीं हैं।
Change PIN⇒पिन बदलें
Current PIN⇒अभी वाला पिन
New PIN (6 digits)⇒नया पिन (6 अंक)
New PIN again⇒नया पिन फिर से
Other phones and computers will need the new PIN.⇒दूसरे फ़ोन और कंप्यूटर पर नया पिन लगेगा।
The two PINs do not match.⇒दोनों पिन एक जैसे नहीं हैं।
Staff PIN⇒स्टाफ का पिन
Staff PIN (6 digits)⇒स्टाफ का पिन (6 अंक)
Staff PIN again⇒स्टाफ का पिन फिर से
Staff phones will need the new PIN. Your own PIN stays the same.⇒स्टाफ के फ़ोन पर नया पिन लगेगा। आपका अपना पिन वही रहेगा।
Your UPI ID⇒आपकी UPI ID
Used for the payment QR code and in WhatsApp reminders. Check it carefully: money goes to this ID.⇒भुगतान के QR कोड और WhatsApp रिमाइंडर में काम आती है। ध्यान से देखें: पैसा इसी ID पर जाएगा।
Payment⇒भुगतान
UPI payment⇒UPI भुगतान
Many banks allow only ₹1 lakh at a time by UPI⇒कई बैंक UPI से एक बार में ₹1 लाख तक ही लेते हैं
UPI QR code for {0} to {1}⇒{1} को {0} का UPI QR कोड
The app cannot see the payment. Check your bank message, then tap Received.⇒ऐप भुगतान नहीं देख सकता। बैंक का संदेश देखकर “मिले” दबाएं।
Enter a name for the file.⇒फ़ाइल का नाम लिखें।
{0} · Added {1}⇒{0} · {1} को जोड़ी
Could not load the file. Check the internet connection and open it again.⇒फ़ाइल नहीं खुली। इंटरनेट देखकर फिर खोलें।
Delete file⇒फ़ाइल हटाएं
{0} of {1} found…⇒{1} में से {0} मिले…
All cases of an advocate⇒एक वकील के सारे केस
All cases at once⇒सारे केस एक साथ
Advocate name, as in the court record⇒वकील का नाम, जैसा कोर्ट के रिकॉर्ड में है
Search again⇒फिर खोजें
Find my cases⇒मेरे केस खोजें
{0} found.⇒{0} मिले।
No case found. Try the name as it is written in an order sheet.⇒कोई केस नहीं मिला। नाम वैसा लिखें जैसा ऑर्डर शीट में है।
Choose a state and district, as other advocates can have the same name.⇒राज्य और ज़िला चुनें, क्योंकि इसी नाम के और वकील भी हो सकते हैं।
Get the other {0} (about ₹{1})⇒बाकी {0} लाएं (करीब ₹{1})
Searches ecourtsindia.com, a private company. Every 100 cases use about ₹{0} of your credit there.⇒यह ecourtsindia.com पर खोजता है, जो निजी कंपनी है। हर 100 केस पर करीब ₹{0} का क्रेडिट लगता है।
No cases were found in this file. Choose the file made by Export in the eCourts app. Its name is usually myCases.txt.⇒इस फ़ाइल में कोई केस नहीं मिला। eCourts ऐप में Export से बनी फ़ाइल चुनें। उसका नाम अक्सर myCases.txt होता है।
Find your cases or choose the file first.⇒पहले अपने केस खोजें या फ़ाइल चुनें।
Choose the file first.⇒पहले फ़ाइल चुनें।
Tick at least one case.⇒कम से कम एक केस पर टिक करें।
{0} of {1} done…⇒{1} में से {0} हो गए…
{0} were saved. Tap Import again for the rest.⇒{0} सेव हो गए। बाकी के लिए फिर “लाएं” दबाएं।
{0} added⇒{0} जोड़े
{0} checked for new dates⇒{0} में नई तारीख देखी
Import from eCourts⇒eCourts से लाएं
Import⇒लाएं
From the eCourts app, free⇒eCourts ऐप से, मुफ़्त
Open the official **eCourts Services** app. It is free.⇒सरकारी **eCourts Services** ऐप खोलें। यह मुफ़्त है।
In Case Status, search by **Advocate** name or bar number. Open each case and tap **Add to My Cases**. This is needed only once.⇒Case Status में **Advocate** के नाम या बार नंबर से खोजें। हर केस खोलकर **Add to My Cases** दबाएं। यह एक ही बार करना है।
In My Cases, tap **Refresh**. Then open the side menu and tap **Export**.⇒My Cases में **Refresh** दबाएं। फिर साइड मेन्यू खोलकर **Export** दबाएं।
Choose that file here.⇒वह फ़ाइल यहां चुनें।
Choose the file⇒फ़ाइल चुनें
eCourts file⇒eCourts की फ़ाइल
{0} already in the app will get new dates. Dates you typed are not changed.⇒ऐप में पहले से मौजूद {0} में नई तारीख आएगी। आपकी लिखी तारीखें नहीं बदलेंगी।
New: {0} of {1} chosen⇒नए: {1} में से {0} चुने
Tick all⇒सब पर टिक करें
Untick all⇒सब टिक हटाएं
No new cases in this file.⇒इस फ़ाइल में कोई नया केस नहीं।
Your short court names (optional)⇒कोर्ट के आपके छोटे नाम (ज़रूरी नहीं)
For example MJM. They are used in the Diary and the print.⇒जैसे MJM। ये डायरी और प्रिंट में आते हैं।
You can bring it back from Settings.⇒इसे सेटिंग से वापस ला सकते हैं।
This also removes its payments ({0}), court dates ({1}) and files ({2}).⇒इसके साथ भुगतान ({0}), तारीखें ({1}) और फ़ाइलें ({2}) भी हटेंगी।
Delete this payment?⇒यह भुगतान हटाएं?
{0} received on {1}.⇒{1} को {0} मिले।
The payment⇒भुगतान
You can bring it back from Settings for 30 days. After that it is erased.⇒इसे 30 दिन तक सेटिंग से वापस ला सकते हैं। उसके बाद यह मिट जाएगी।
Delete this court date?⇒यह तारीख हटाएं?
Case deleted⇒केस हटा दिया
Payment deleted⇒भुगतान हटा दिया
Court date deleted⇒तारीख हटा दी
File deleted⇒फ़ाइल हटा दी
Court removed⇒कोर्ट हटा दिया
Purpose removed⇒प्रयोजन हटा दिया
Your diary is full⇒आपकी डायरी भरी है
{0} already has {1} important cases: {2}. Do you really want to add this one?⇒{0} को पहले से {1} ज़रूरी केस हैं: {2}। क्या सच में इसे भी जोड़ना है?
 and more⇒ और अन्य
Add anyway⇒फिर भी जोड़ें
{0} is marked important⇒{0} को ज़रूरी मान लिया
{0} is not marked now⇒{0} से निशान हटा दिया
This file could not be added.⇒यह फ़ाइल नहीं जुड़ सकी।
{0} file added⇒{0} फ़ाइल जोड़ी
{0} files added⇒{0} फ़ाइलें जोड़ीं
Could not open the calendar. Check the internet connection.⇒कैलेंडर नहीं खुला। इंटरनेट देखें।
Hide amounts⇒रकम छिपाएं
eCourts checked⇒eCourts देख लिया
Court date changed⇒तारीख बदल दी
Case saved⇒केस सेव हो गया
Payment saved⇒भुगतान सेव हो गया
Promised date saved⇒वादे की तारीख सेव हो गई
Court date saved⇒तारीख सेव हो गई
File saved⇒फ़ाइल सेव हो गई
Court saved⇒कोर्ट सेव हो गया
Purpose saved⇒प्रयोजन सेव हो गया
UPI ID saved⇒UPI ID सेव हो गई
Name saved⇒नाम सेव हो गया
PIN changed⇒पिन बदल गया
Staff PIN saved⇒स्टाफ का पिन सेव हो गया
Last payment today⇒आखिरी भुगतान आज
{0} since last payment⇒आखिरी भुगतान को {0}
No payment yet, added today⇒अभी भुगतान नहीं, आज जोड़ा
No payment in {0}⇒{0} से भुगतान नहीं
Remind⇒याद दिलाएं
Remind about {0} on WhatsApp⇒{0} के बारे में WhatsApp पर याद दिलाएं
Still to receive⇒अभी लेना बाकी
{1} from {0} case⇒{0} केस से {1}
{1} from {0} cases⇒{0} केस से {1}
From {0} case⇒{0} केस से
From {0} cases⇒{0} केस से
Promised but late⇒वादा निकल गया
Promised in the next 7 days⇒अगले 7 दिन के वादे
Received this month⇒इस महीने मिले
Same as {0}⇒{0} जितना ही
{0} more than {1}⇒{1} से {0} ज़्यादा
{0} less than {1}⇒{1} से {0} कम
Received in the last six months⇒पिछले छह महीने में मिले
amount hidden⇒रकम छिपी है
Amount hidden⇒रकम छिपी है
{0}% received⇒{0}% मिले
Waiting longest⇒सबसे पुराने बाकी
Cases you add will show here.⇒जो केस जोड़ेंगे वे यहां दिखेंगे।
All pending cases are promised above.⇒सभी बाकी केस ऊपर वादे में हैं।
Nothing is pending.⇒कुछ बाकी नहीं है।
Latest payments⇒हाल के भुगतान
Automatic court dates are off⇒अपने आप तारीख लाना बंद है
Automatic court dates are on⇒अपने आप तारीख लाना चालू है
Get court dates automatically?⇒तारीखें अपने आप लाएं?
CNR numbers are sent to ecourtsindia.com, a private company, and each check uses its credit. Dates can be wrong or late, so keep checking with the court.⇒CNR नंबर ecourtsindia.com को जाते हैं, जो निजी कंपनी है, और हर बार क्रेडिट लगता है। तारीख गलत या देर से आ सकती है, इसलिए कोर्ट से भी देखते रहें।
Staff can open the app⇒स्टाफ ऐप खोल सकता है
Staff are signed out⇒स्टाफ लॉग आउट हो गया
Turn off the staff login?⇒स्टाफ का लॉगिन बंद करें?
Staff phones are signed out at once. Nothing they entered is lost.⇒स्टाफ के फ़ोन तुरंत लॉग आउट होंगे। उनका भरा कुछ नहीं जाएगा।
Sign out other devices?⇒दूसरे फ़ोन और कंप्यूटर लॉग आउट करें?
Every other phone and computer will need the PIN again. This one stays signed in.⇒बाकी सब पर फिर पिन लगेगा। यह वाला खुला रहेगा।
Sign out others⇒दूसरे लॉग आउट करें
Other devices are signed out⇒बाकी सब लॉग आउट हो गए
Not logged out. Check the internet connection.⇒लॉग आउट नहीं हुआ। इंटरनेट देखें।
Logging out…⇒लॉग आउट हो रहा है…
Log out⇒लॉग आउट
You will need the PIN to open the app again.⇒ऐप फिर खोलने के लिए पिन लगेगा।
Staff login⇒स्टाफ का लॉगिन
You can add and update cases, court dates and papers.⇒आप केस, तारीखें और कागज़ जोड़ और बदल सकते हैं।
You⇒आप
Add it to show a payment QR code⇒भुगतान का QR कोड दिखाने के लिए भरें
Courts⇒कोर्ट
Add court⇒कोर्ट जोड़ें
No case yet⇒अभी कोई केस नहीं
Add your courts once. Then choose one from the list in every case and court date.⇒अपने कोर्ट एक बार जोड़ लें। फिर हर केस और तारीख में सूची से चुनें।
Purposes⇒प्रयोजन
Add purpose⇒प्रयोजन जोड़ें
Tap the star on the important ones. In the Diary, a day with {0} of them turns orange and with {1} red.⇒ज़रूरी वाले पर तारा दबाएं। डायरी में ऐसे {0} केस होने पर दिन नारंगी और {1} पर लाल हो जाता है।
{0} is important⇒{0} ज़रूरी है
Add your usual purposes once. Then choose one from the list in every case and court date.⇒अपने रोज़ के प्रयोजन एक बार जोड़ लें। फिर हर केस और तारीख में सूची से चुनें।
With CNR, case no. and next date. Do it again any time for new dates.⇒CNR, केस नं. और अगली तारीख के साथ। नई तारीखों के लिए फिर कभी भी करें।
Automatic court dates⇒अपने आप तारीख
Next dates from eCourts⇒eCourts से अगली तारीखें
Needs a key from ecourtsindia.com, added in Vercel. The same key finds all your cases by your name.⇒ecourtsindia.com की key चाहिए, जो Vercel में डाली जाती है। उसी से आपके नाम के सारे केस भी मिलते हैं।
On. Cases with a CNR are checked at 8 pm after their court date.⇒चालू है। CNR वाले केस पेशी के बाद शाम 8 बजे देखे जाते हैं।
Looks up the next date at 8 pm after each court date.⇒हर पेशी के बाद शाम 8 बजे अगली तारीख देखता है।
{0} check used so far⇒अब तक {0} बार देखा
{0} checks used so far⇒अब तक {0} बार देखा
Security⇒सुरक्षा
Sign out other devices⇒दूसरे फ़ोन और कंप्यूटर लॉग आउट करें
Staff login is off⇒स्टाफ का लॉगिन बंद है
Staff see cases, court dates and papers. They never see amounts or descriptions, and cannot delete.⇒स्टाफ केस, तारीखें और कागज़ देखता है। रकम और विवरण कभी नहीं दिखते, और वे कुछ हटा नहीं सकते।
Set a staff PIN⇒स्टाफ का पिन बनाएं
Change staff PIN⇒स्टाफ का पिन बदलें
Download for Excel⇒Excel के लिए डाउनलोड
Cases and payments⇒केस और भुगतान
File storage⇒फ़ाइलों की जगह
{0} file, {1} used of {2} MB.⇒{0} फ़ाइल, {2} MB में से {1} भरा।
{0} files, {1} used of {2} MB.⇒{0} फ़ाइलें, {2} MB में से {1} भरा।
Nothing used of {0} MB.⇒{0} MB पूरा खाली है।
Deleted files free their space after 30 days.⇒हटाई फ़ाइलों की जगह 30 दिन बाद खाली होती है।
Recently deleted⇒हाल में हटाए
Nothing deleted.⇒कुछ नहीं हटाया।
File⇒फ़ाइल
{0} is over 4 MB. Add photos of its pages instead.⇒{0} 4 MB से बड़ी है। उसके पन्नों की फ़ोटो जोड़ें।
{0} cannot be opened. Only photos and PDF files can be added.⇒{0} नहीं खुल सकी। सिर्फ़ फ़ोटो और PDF जोड़ सकते हैं।
{0} is too large.⇒{0} बहुत बड़ी है।
*Payment received*⇒*भुगतान मिला*
{0} on {1}⇒{1} को {0}
For: {0}⇒विषय: {0}
Pending: {0}⇒बाकी: {0}
Nothing is pending. Thank you.⇒कुछ बाकी नहीं है। धन्यवाद।
Date: {0}⇒तारीख: {0}
Total: {0}⇒कुल: {0}
Payments received:⇒मिले हुए भुगतान:
Received: {0}⇒मिले: {0}
*Pending: {0}*⇒*बाकी: {0}*
Hello,⇒नमस्ते,
The next court date in {0} is *{1}*.⇒{0} में अगली तारीख *{1}* है।
*Court list, {0}*⇒*कोर्ट की सूची, {0}*
This is a gentle reminder about {0}.⇒{0} के बारे में याद दिलाना था।
Promised date: {0}⇒वादे की तारीख: {0}
UPI ID: {0}⇒UPI ID: {0}
Kindly arrange the payment. Thank you.⇒कृपया भुगतान कर दें। धन्यवाद।
Hindi spelling⇒हिंदी वर्तनी
Hindi spelling of names⇒नामों की हिंदी
Correct a name⇒नाम सही करें
Names typed in English are shown in Hindi. If one is spelled wrong, put it right here once.⇒अंग्रेज़ी में लिखे नाम हिंदी में दिखते हैं। कोई नाम गलत दिखे तो यहां एक बार सही कर दें।
Name in English⇒अंग्रेज़ी में नाम
In Hindi⇒हिंदी में
This spelling is used everywhere in the Hindi app. Leave it empty to go back to the automatic one.⇒पूरे हिंदी ऐप में यही लिखा दिखेगा। खाली छोड़ने पर ऐप खुद लिखेगा।
Spelling saved⇒नाम सही हो गया
Write the name in English letters.⇒नाम अंग्रेज़ी अक्षरों में लिखें।
Write the spelling in Hindi letters.⇒हिंदी अक्षरों में लिखें।
Write one Hindi word for each English word.⇒हर अंग्रेज़ी शब्द के लिए एक हिंदी शब्द लिखें।
New date from eCourts: {0}⇒eCourts से नई तारीख: {0}
Automatic court dates: {0}⇒अपने आप तारीख: {0}
Language and colours⇒भाषा और रंग
Language⇒भाषा
Colours⇒रंग
Automatic⇒अपने आप
Light⇒सफ़ेद
Dark⇒काला
Automatic follows the setting of this phone or computer.⇒“अपने आप” में फ़ोन या कंप्यूटर की सेटिंग चलती है।
Speak⇒बोलें
Listening… speak now⇒सुन रहे हैं… बोलिए
Stop⇒रोकें
Allow the microphone for this app, then tap again.⇒इस ऐप को माइक की अनुमति दें, फिर दबाएं।
Speaking does not work here. Tap the box and use the mic on the keyboard.⇒यहां बोलना नहीं चलता। बॉक्स दबाकर कीबोर्ड का माइक इस्तेमाल करें।
Nothing was heard. Tap and speak again.⇒कुछ सुनाई नहीं दिया। दबाकर फिर बोलें।
Speaking needs the internet. Check the connection.⇒बोलने के लिए इंटरनेट चाहिए। कनेक्शन देखें।
Search all rulings⇒सारी रूलिंग में खोजें
Injunction, निषेधाज्ञा, 151 CPC⇒निषेधाज्ञा, injunction, 151 CPC
All files⇒सभी फ़ाइलें
Your Word files⇒आपकी Word फ़ाइलें
Add Word file⇒Word फ़ाइल जोड़ें
Try these⇒इन्हें खोजकर देखें
Recent searches⇒हाल की खोज
{0} ruling⇒{0} रूलिंग
{0} rulings⇒{0} रूलिंग
{0} ruling found⇒{0} रूलिंग मिली
{0} rulings found⇒{0} रूलिंग मिलीं
No ruling has all of these words. These come closest.⇒इन सब शब्दों वाली रूलिंग नहीं मिली। ये सबसे करीब हैं।
No ruling found. Try fewer words.⇒कोई रूलिंग नहीं मिली। कम शब्द लिखें।
Your lists⇒आपकी सूचियां
Also in {0} other list⇒{0} और सूची में भी है
Also in {0} other lists⇒{0} और सूचियों में भी है
Read in the file⇒फ़ाइल में पढ़ें
Copied⇒कॉपी हो गई
Find in this file⇒इस फ़ाइल में खोजें
{0} of {1}⇒{0} / {1}
Not found⇒नहीं मिला
Previous match⇒पिछला
Next match⇒अगला
Previous part⇒पिछला भाग
Next part⇒अगला भाग
Part {0} of {1}⇒भाग {0} / {1}
Reading the file…⇒फ़ाइल पढ़ रहे हैं…
This is not a Word file. Choose a .doc or .docx file.⇒यह Word फ़ाइल नहीं है। .doc या .docx फ़ाइल चुनें।
This Word file has a password. Save it without one, then add it.⇒इस Word फ़ाइल में पासवर्ड है। बिना पासवर्ड सेव करके जोड़ें।
No text was found in this file.⇒इस फ़ाइल में कुछ लिखा नहीं मिला।
This file is too long.⇒यह फ़ाइल बहुत लंबी है।
Replace {0}?⇒{0} को बदलें?
A file with this name is already here. The new one takes its place, and the old one stays in Settings under Recently deleted.⇒इस नाम की फ़ाइल पहले से है। नई उसकी जगह आएगी, और पुरानी सेटिंग में “हाल में हटाए” में रहेगी।
Replace⇒बदलें
{0} added, {1} rulings⇒{0} जोड़ी, {1} रूलिंग
Delete {0}⇒{0} को हटाएं
The rulings could not be loaded. Check the internet connection.⇒रूलिंग नहीं खुलीं। इंटरनेट देखें।
Add your Word file of rulings⇒अपनी रूलिंग की Word फ़ाइल जोड़ें
Then find any ruling here by typing or speaking, in Hindi or English.⇒फिर यहां लिखकर या बोलकर कोई भी रूलिंग खोजें, हिंदी या अंग्रेज़ी में।
Old Hindi fonts such as Kruti Dev are turned into normal Hindi.⇒कृति देव जैसे पुराने हिंदी फ़ॉन्ट अपने आप सामान्य हिंदी में बदल जाते हैं।
Start⇒शुरुआत
`;

export const hindi: Record<string, string> = Object.fromEntries(TEXTS.split('\n').filter((l) => l.includes('⇒')).map((l) => l.split('⇒')));
