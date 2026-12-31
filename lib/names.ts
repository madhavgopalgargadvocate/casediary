import { getLang } from './i18n.ts';
import { TERMS } from './legal.ts';

/* Shows what was typed in English in Hindi letters: names by their sound, words of the court by their meaning.
   What is saved never changes. A wrong spelling can be put right in Settings, and that comes first. */

/** Names whose Hindi spelling cannot be told from the English letters, and common words */
const WORDS = `
aakash आकाश, aarti आरती, aasha आशा, abdul अब्दुल, abhay अभय, abhinav अभिनव, abhishek अभिषेक, abid आबिद, achal अचल, aditya आदित्य, adv एड., advocate अधिवक्ता, afsana अफसाना, agarwal अग्रवाल, aggarwal अग्रवाल, agrawal अग्रवाल, ahmad अहमद, ahmed अहमद, ahuja आहूजा, ajay अजय, ajit अजीत, ajmer अजमेर, akbar अकबर, akhil अखिल, akhilesh अखिलेश, akram अकरम, alam आलम, ali अली, alka अलका, alok आलोक, alwar अलवर, aman अमन, amar अमर, amba अंबा, ambalal अंबालाल, amin अमीन, amit अमित, amita अमिता, amrit अमृत, anand आनंद, anant अनंत, anil अनिल, anita अनीता, anju अंजू, ankit अंकित, ankita अंकिता, ankur अंकुर, anoop अनूप, ansari अंसारी, anu अनु, anuj अनुज, anup अनूप, anuradha अनुराधा, anurag अनुराग, anwar अनवर, archana अर्चना, arjun अर्जुन, arora अरोड़ा, arun अरुण, aruna अरुणा, arvind अरविंद, arya आर्य, asha आशा, ashish आशीष, ashok अशोक, ashwani अश्विनी, ashwini अश्विनी, asif आसिफ, aslam असलम, atul अतुल, avinash अविनाश, ayub अयूब, aziz अज़ीज़,
babita बबीता, babu बाबू, babulal बाबूलाल, badri बद्री, bagra बागड़ा, bahadur बहादुर, bai बाई, bajaj बजाज, bajrang बजरंग, bal बाल, bala बाला, balaji बालाजी, baldev बलदेव, balram बलराम, balwant बलवंत, balwan बलवान, banarasi बनारसी, banna बन्ना, bano बानो, bansal बंसल, bansi बंसी, banwari बनवारी, basant बसंत, beawar ब्यावर, begum बेगम, bhadana भड़ाना, bhagat भगत, bhagchand भागचंद, bhagirath भागीरथ, bhagwan भगवान, bhagwat भागवत, bhagwati भगवती, bhai भाई, bhairu भैरू, bhandari भंडारी, bhanu भानु, bhanwar भंवर, bhanwarlal भंवरलाल, bharat भरत, bharati भारती, bharti भारती, bhatia भाटिया, bhati भाटी, bhatt भट्ट, bhatnagar भटनागर, bhavna भावना, bheem भीम, bheru भैरू, bhilwara भीलवाड़ा, bhim भीम, bhola भोला, bhopal भोपाल, bhupendra भूपेंद्र, bihari बिहारी, bijay बिजय, bikaner बीकानेर, bimla बिमला, birdi बिरदी, birdichand बिरदीचंद, birla बिड़ला, bishnoi बिश्नोई, brahman ब्राह्मण, brij बृज, brijesh बृजेश, brijmohan बृजमोहन, budh बुध,
champa चंपा, champalal चंपालाल, chandan चंदन, chand चंद, chanda चंदा, chander चंद्र, chandra चंद्र, chandrakant चंद्रकांत, chaudhary चौधरी, chaudhari चौधरी, choudhary चौधरी, choudhari चौधरी, chauhan चौहान, chetan चेतन, chhagan छगन, chhotu छोटू, chhotulal छोटूलाल, chitra चित्रा, chittorgarh चित्तौड़गढ़, chopra चोपड़ा, chotu छोटू,
dalal दलाल, dalip दलीप, damodar दामोदर, daulat दौलत, dave दवे, deep दीप, deepa दीपा, deepak दीपक, deepika दीपिका, delhi दिल्ली, deo देव, desai देसाई, dev देव, devendra देवेंद्र, devi देवी, devilal देवीलाल, dharam धर्म, dharmendra धर्मेंद्र, dharmesh धर्मेश, dharmichand धर्मीचंद, dhanraj धनराज, dheeraj धीरज, dilip दिलीप, dinesh दिनेश, dipak दीपक, divya दिव्या, dubey दुबे, dudi डूडी, dungar डूंगर, durga दुर्गा, dutt दत्त, dwarka द्वारका,
farooq फारूक, fatima फातिमा, fateh फतेह, gajanand गजानंद, gajendra गजेंद्र, gandhi गांधी, ganesh गणेश, ganga गंगा, ganpat गणपत, garg गर्ग, gaur गौड़, gaurav गौरव, gauri गौरी, gautam गौतम, gayatri गायत्री, geeta गीता, gehlot गहलोत, ghan घन, ghanshyam घनश्याम, ghewar घेवर, ghosh घोष, ghisa घीसा, ghisu घीसू, ghulam गुलाम, girdhari गिरधारी, giri गिरी, girish गिरीश, girraj गिर्राज, gita गीता, godara गोदारा, goel गोयल, gopal गोपाल, gopi गोपी, gordhan गोर्धन, goswami गोस्वामी, govardhan गोवर्धन, govind गोविंद, goyal गोयल, gujar गुर्जर, gujarat गुजरात, gulab गुलाब, gupta गुप्ता, gurjar गुर्जर, guru गुरु,
haji हाजी, hanuman हनुमान, hansraj हंसराज, hari हरि, haridas हरिदास, harish हरीश, hariom हरिओम, harsh हर्ष, haryana हरियाणा, hasan हसन, hastimal हस्तीमल, hazari हजारी, heera हीरा, heeralal हीरालाल, hema हेमा, hemant हेमंत, hemlata हेमलता, himanshu हिमांशु, himmat हिम्मत, hira हीरा, hiralal हीरालाल, hitesh हितेश, hukam हुकम, hukum हुकुम, hussain हुसैन, husain हुसैन,
ibrahim इब्राहिम, imran इमरान, india इंडिया, indore इंदौर, indra इंद्र, indu इंदु, iqbal इकबाल, irfan इरफान, ishwar ईश्वर, islam इस्लाम, ismail इस्माइल,
jafar जाफर, jagan जगन, jagat जगत, jagdish जगदीश, jagjit जगजीत, jai जय, jain जैन, jaipur जयपुर, jaisalmer जैसलमेर, jakhar जाखड़, jamna जमना, janak जनक, jangid जांगिड़, jat जाट, jaswant जसवंत, javed जावेद, jaya जया, jeet जीत, jethmal जेठमल, jha झा, jitendra जितेंद्र, jodhpur जोधपुर, joshi जोशी, jugal जुगल, juhi जूही, jyoti ज्योति,
kabir कबीर, kailash कैलाश, kala काला, kalu कालू, kalulal कालूलाल, kaluram कालूराम, kamal कमल, kamala कमला, kamla कमला, kamlesh कमलेश, kanhaiya कन्हैया, kanta कांता, kanti कांति, kantilal कांतिलाल, kanwar कंवर, kapil कपिल, kapoor कपूर, karan करण, karim करीम, karni करणी, kashi काशी, kashyap कश्यप, kaushal कौशल, kaushalya कौशल्या, kaur कौर, kavita कविता, kedar केदार, kesar केसर, keshav केशव, khan खान, khandelwal खंडेलवाल, khanna खन्ना, khatik खटीक, khatri खत्री, khem खेम, khemchand खेमचंद, kiran किरण, kishan किशन, kishangarh किशनगढ़, kishor किशोर, kishore किशोर, kishori किशोरी, kohli कोहली, komal कोमल, kota कोटा, kothari कोठारी, krishan कृष्ण, krishna कृष्णा, kuldeep कुलदीप, kulwant कुलवंत, kumar कुमार, kumari कुमारी, kumawat कुमावत, kumhar कुम्हार, kundan कुंदन, kunj कुंज, kushal कुशल, kusum कुसुम,
ladu लादू, laduram लादूराम, lakhan लखन, lakshmi लक्ष्मी, lal लाल, lala लाला, lalchand लालचंद, lalit ललित, lalita ललिता, lata लता, laxman लक्ष्मण, laxmi लक्ष्मी, leela लीला, lila लीला, lodha लोढ़ा, lohar लोहार, lokesh लोकेश,
madan मदन, madhav माधव, madho माधो, madhu मधु, madhya मध्य, mahadev महादेव, mahaveer महावीर, mahavir महावीर, mahendra महेंद्र, mahesh महेश, maheshwari माहेश्वरी, mahipal महिपाल, mahila महिला, makwana मकवाना, malhotra मल्होत्रा, mali माली, malik मलिक, mamta ममता, mana माना, manak माणक, mangal मंगल, mangi मांगी, mangilal मांगीलाल, manish मनीष, manisha मनीषा, manju मंजू, manohar मनोहर, manoj मनोज, mansingh मानसिंह, mathur माथुर, maya माया, md मोहम्मद, meena मीना, meera मीरा, megh मेघ, megha मेघा, mehra मेहरा, mehta मेहता, mewar मेवाड़, mina मीणा, mishra मिश्रा, mithalal मिट्ठालाल, mitthalal मिट्ठालाल, mittal मित्तल, modi मोदी, mohan मोहन, mohammad मोहम्मद, mohammed मोहम्मद, mohd मोहम्मद, mohini मोहिनी, moti मोती, mukesh मुकेश, muktilal मुक्तिलाल, mukut मुकुट, mumbai मुंबई, mumtaz मुमताज़, munna मुन्ना, munni मुन्नी, murari मुरारी, murli मुरली, murlidhar मुरलीधर, mustafa मुस्तफा,
nagar नगर, nagaur नागौर, nahar नाहर, nand नंद, nanda नंदा, nandlal नंदलाल, narayan नारायण, narendra नरेंद्र, naresh नरेश, nath नाथ, nathu नाथू, nathulal नाथूलाल, nathuram नाथूराम, navin नवीन, naveen नवीन, navratan नवरत्न, nawal नवल, neelam नीलम, neeraj नीरज, neeta नीता, neha नेहा, nemichand नेमीचंद, nemi नेमी, nirmal निर्मल, nirmala निर्मला, nisha निशा, nitesh नितेश, nitin नितिन, noor नूर, nyay न्याय, om ओम, omprakash ओमप्रकाश,
padam पदम, padma पद्मा, pal पाल, pali पाली, panchal पांचाल, pandey पांडे, pandit पंडित, panna पन्ना, pannalal पन्नालाल, paras पारस, parasmal पारसमल, pareek पारीक, parihar परिहार, parmar परमार, parmeshwar परमेश्वर, parvati पार्वती, parveen परवीन, parwati पार्वती, patel पटेल, pathan पठान, patni पाटनी, patwa पटवा, pawan पवन, phool फूल, phoolchand फूलचंद, pinki पिंकी, pooja पूजा, poonam पूनम, prabha प्रभा, prabhu प्रभु, pradeep प्रदीप, pradip प्रदीप, prahlad प्रहलाद, prajapat प्रजापत, prajapati प्रजापति, prakash प्रकाश, pramod प्रमोद, prasad प्रसाद, prashant प्रशांत, pratap प्रताप, prateek प्रतीक, praveen प्रवीण, pravin प्रवीण, preeti प्रीति, prem प्रेम, premchand प्रेमचंद, priya प्रिया, priyanka प्रियंका, puja पूजा, pukhraj पुखराज, punjab पंजाब, puran पूरण, puri पुरी, purohit पुरोहित, purushottam पुरुषोत्तम, pushkar पुष्कर, pushpa पुष्पा, pushpendra पुष्पेंद्र,
radha राधा, radhey राधे, radhe राधे, radheshyam राधेश्याम, rafiq रफीक, raghav राघव, raghu रघु, raghunath रघुनाथ, raghuveer रघुवीर, rahul राहुल, rai राय, raj राज, raja राजा, rajan राजन, rajasthan राजस्थान, rajat रजत, rajendra राजेंद्र, rajesh राजेश, rajkumar राजकुमार, rajiv राजीव, rajeev राजीव, rajni रजनी, rajpal राजपाल, rajput राजपूत, rajsamand राजसमंद, raju राजू, raka रांका, rakesh राकेश, ram राम, rama रामा, raman रमन, ramawatar रामावतार, ramchandra रामचंद्र, ramdev रामदेव, rameshwar रामेश्वर, ramesh रमेश, ramniwas रामनिवास, ramswaroop रामस्वरूप, rana राणा, rani रानी, ranjeet रणजीत, ranjit रणजीत, ranveer रणवीर, rao राव, rashid राशिद, rashmi रश्मि, ratan रतन, rathi राठी, rathod राठौड़, rathore राठौड़, rathor राठौड़, ravi रवि, ravindra रवींद्र, rawat रावत, reena रीना, rekha रेखा, renu रेणु, ritu रितु, rohit रोहित, roop रूप, roshan रोशन, roy रॉय, rukmani रुक्मणी,
sachin सचिन, sadhna साधना, sahib साहिब, sahu साहू, saini सैनी, salim सलीम, saleem सलीम, samdariya समदड़िया, sameer समीर, sampat संपत, sandeep संदीप, sangeeta संगीता, sanjay संजय, sanju संजू, sanjeev संजीव, sankhla सांखला, santosh संतोष, santra संतरा, sanwar सांवर, sanwarlal सांवरलाल, sanwarmal सांवरमल, sapna सपना, saraswati सरस्वती, sardar सरदार, sarita सरिता, sarla सरला, saroj सरोज, sarswat सारस्वत, sasi शशि, satish सतीश, satya सत्य, satyanarayan सत्यनारायण, satyendra सत्येंद्र, savita सविता, savitri सावित्री, sen सेन, seema सीमा, seeta सीता, seth सेठ, sethi सेठी, shah शाह, shahid शाहिद, shaikh शेख, sheikh शेख, shakeel शकील, shakti शक्ति, shakuntala शकुंतला, shanker शंकर, shankar शंकर, shanta शांता, shanti शांति, shantilal शांतिलाल, sharad शरद, sharda शारदा, sharma शर्मा, shashi शशि, sheela शीला, shekh शेख, shekhar शेखर, shekhawat शेखावत, sher शेर, shiv शिव, shiva शिवा, shivraj शिवराज, shobha शोभा, shree श्री, shri श्री, shrimati श्रीमती, shyam श्याम, shyamlal श्यामलाल, siddharth सिद्धार्थ, sikar सीकर, sindhi सिंधी, singh सिंह, singhal सिंघल, singhvi सिंघवी, sinha सिन्हा, sita सीता, smt श्रीमती, sohan सोहन, solanki सोलंकी, soni सोनी, sonia सोनिया, sonu सोनू, sri श्री, srivastava श्रीवास्तव, subhash सुभाष, sudarshan सुदर्शन, sudha सुधा, sudhir सुधीर, sugan सुगन, sukhdev सुखदेव, sultan सुल्तान, suman सुमन, sumer सुमेर, sumit सुमित, sunil सुनील, sunita सुनीता, suraj सूरज, surana सुराणा, surendra सुरेंद्र, suresh सुरेश, surya सूर्य, sushil सुशील, sushila सुशीला, suthar सुथार, swami स्वामी, swaroop स्वरूप,
tak टाक, tara तारा, tarun तरुण, teja तेजा, tej तेज, tejpal तेजपाल, thakur ठाकुर, tilak तिलक, tiwari तिवारी, tonk टोंक, trilok त्रिलोक, trivedi त्रिवेदी, tulsi तुलसी, tyagi त्यागी, uday उदय, udaipur उदयपुर, ujjain उज्जैन, uma उमा, umesh उमेश, umed उम्मेद, umrao उमराव, usha उषा, usman उस्मान, uttam उत्तम, uttar उत्तर, vaishnav वैष्णव, vaid वैद, vandana वंदना, varsha वर्षा, varun वरुण, vasudev वासुदेव, ved वेद, veena वीणा, veer वीर, verma वर्मा, vijay विजय, vijaya विजया, vikas विकास, vikram विक्रम, vimal विमल, vimla विमला, vinay विनय, vineet विनीत, vinod विनोद, vipin विपिन, virendra वीरेंद्र, vishal विशाल, vishnu विष्णु, vishwanath विश्वनाथ, vivek विवेक, vyas व्यास, yadav यादव, yash यश, yashoda यशोदा, yashwant यशवंत, yogendra योगेंद्र, yogesh योगेश, yusuf यूसुफ, zakir ज़ाकिर,
akash आकाश, anjali अंजलि, ashraf अशरफ, asgar असगर, bhagya भाग्य, bhagwandas भगवानदास, bhupesh भूपेश, bhuvan भुवन, birju बिरजू, bhoma भोमा, bhura भूरा, chagan छगन, chhoti छोटी, chhota छोटा, chotti छोटी, choti छोटी, dhanna धन्ना, dhan धन, dheer धीर, dhruv ध्रुव, farhan फरहान, gaje गजे, gopi गोपी, gyan ज्ञान, gyarsi ग्यारसी, gyanchand ज्ञानचंद, harendra हरेंद्र, hem हेम, inder इंदर, inderjeet इंद्रजीत, jawahar जवाहर, jawaja जवाजा, jagruti जागृति, javaharlal जवाहरलाल, jawaharlal जवाहरलाल, jeevan जीवन, jivan जीवन, jaggu जग्गू, jasraj जसराज, jamil जमील, junaid जुनैद, kajod कजोड़, kana काना, kesari केसरी, khushi खुशी, khushboo खुशबू, kistur किस्तूर, kastur कस्तूर, kasturi कस्तूरी, lekhraj लेखराज, likhma लिखमा, magan मगन, mahaver महावर, masuda मसूदा, maharaj महाराज, mool मूल, mul मूल, mulchand मूलचंद, moolchand मूलचंद, mukul मुकुल, manmohan मनमोहन, manohari मनोहरी, manorama मनोरमा, meenakshi मीनाक्षी, mitha मिठा, monika मोनिका, monu मोनू, mushtaq मुश्ताक, naresh नरेश, nasir नासिर, nazir नज़ीर, nihal निहाल, nikhil निखिल, niraj नीरज, nita नीता, om ओम, omkar ओमकार, onkar ओंकार, parmanand परमानंद, parasram परसराम, peer पीर, piyush पीयूष, pokar पोकर, pooran पूरण, pratibha प्रतिभा, prithvi पृथ्वी, prithviraj पृथ्वीराज, prithvi पृथ्वी, punam पूनम, punamchand पूनमचंद, punit पुनीत, puneet पुनीत, pyare प्यारे, pyarelal प्यारेलाल, rajkumari राजकुमारी, rameshchand रमेशचंद, ramkishan रामकिशन, ranglal रंगलाल, rang रंग, rehman रहमान, rahman रहमान, reshma रेशमा, rishi ऋषि, rohitash रोहिताश, roopchand रूपचंद, rup रूप, rupa रूपा, rukma रुकमा, sagar सागर, salma सलमा, samina समीना, sandip संदीप, sangita संगीता, satnam सतनाम, shabana शबाना, shaitan शैतान, shambhu शंभू, sharukh शाहरुख, shahrukh शाहरुख, shivani शिवानी, shravan श्रवण, shrawan श्रवण, sharwan श्रवण, shubham शुभम, shweta श्वेता, sitaram सीताराम, sona सोना, sneha स्नेहा, subhas सुभाष, sukh सुख, surbhi सुरभि, surjit सुरजीत, surjeet सुरजीत, surji सुरजी, sushma सुषमा, swati स्वाति, taj ताज, takhat तख्त, tanuja तनुजा, tikam टीकम, tikamchand टीकमचंद, toda टोडा, tejaram तेजाराम, uma उमा, umar उमर, urmila उर्मिला, utsav उत्सव, vaibhav वैभव, varma वर्मा, veeram वीरम, venkatesh वेंकटेश, vijendra विजेंद्र, vidya विद्या, vikrant विक्रांत, vineeta विनीता, vinita विनीता, wasim वसीम, waseem वसीम, yasin यासीन, yogita योगिता, zubair ज़ुबैर, zahid ज़ाहिद,
bangalore बेंगलुरु, barmer बाड़मेर, baran बारां, bharatpur भरतपुर, bundi बूंदी, bijaynagar बिजयनगर, churu चूरू, dausa दौसा, dholpur धौलपुर, dungarpur डूंगरपुर, ganganagar गंगानगर, hanumangarh हनुमानगढ़, jalore जालौर, jhalawar झालावाड़, jhunjhunu झुंझुनूं, karauli करौली, kekri केकड़ी, nasirabad नसीराबाद, pratapgarh प्रतापगढ़, sirohi सिरोही, banswara बांसवाड़ा, sawai सवाई, madhopur माधोपुर, pradesh प्रदेश, andhra आंध्र, arunachal अरुणाचल, assam असम, bengal बंगाल, chhattisgarh छत्तीसगढ़, chandigarh चंडीगढ़, goa गोवा, himachal हिमाचल, jammu जम्मू, kashmir कश्मीर, jharkhand झारखंड, karnataka कर्नाटक, kerala केरल, ladakh लद्दाख, maharashtra महाराष्ट्र, manipur मणिपुर, meghalaya मेघालय, mizoram मिज़ोरम, nagaland नागालैंड, odisha ओडिशा, puducherry पुडुचेरी, sikkim सिक्किम, tamil तमिल, nadu नाडु, telangana तेलंगाना, tripura त्रिपुरा, uttarakhand उत्तराखंड, andaman अंडमान, nicobar निकोबार, islands द्वीप, dadra दादरा, haveli हवेली, daman दमन, diu दीव, lakshadweep लक्षद्वीप, north उत्तर, south दक्षिण, east पूर्व, west पश्चिम, city शहर, village गांव, colony कॉलोनी, market मार्केट, bazar बाज़ार, bazaar बाज़ार,
petroleum पेट्रोलियम, oil ऑयल, gas गैस, power पावर, electricity बिजली, water जल, department विभाग, officer अधिकारी, executive अधिशाषी, engineer अभियंता, parishad परिषद, palika पालिका, nigam निगम, mandir मंदिर, temple मंदिर, masjid मस्जिद, samiti समिति, sangh संघ, mandal मंडल, seva सेवा, vidyalaya विद्यालय, technologies टेक्नोलॉजीज, technology टेक्नोलॉजी, solutions सॉल्यूशंस, systems सिस्टम्स, telecom टेलीकॉम, mobile मोबाइल, mobiles मोबाइल, auto ऑटो, automobiles ऑटोमोबाइल्स, car कार, tractor ट्रैक्टर, tractors ट्रैक्टर्स, life लाइफ, health हेल्थ, capital कैपिटल, housing हाउसिंग, credit क्रेडिट, investment इन्वेस्टमेंट, fund फंड, estate एस्टेट, real रियल, developers डेवलपर्स, developer डेवलपर, infra इंफ्रा, infrastructure इंफ्रास्ट्रक्चर, food फूड, foods फूड्स, mills मिल्स, mill मिल, cotton कॉटन, wool ऊन, woollen वूलन, cloth कपड़ा, garments गारमेंट्स, tent टेंट, clinic क्लिनिक, pharma फार्मा, chemicals केमिकल्स, plastic प्लास्टिक, paints पेंट्स, tiles टाइल्स, stone स्टोन, crusher क्रेशर, public पब्लिक, central सेंट्रल, reserve रिजर्व, rural ग्रामीण, urban शहरी, development विकास, authority प्राधिकरण, railway रेलवे, post डाक, income आय, tax कर, test टेस्ट, import इंपोर्ट,

abad आबाद, ahmedabad अहमदाबाद, allahabad इलाहाबाद, ganj गंज, garh गढ़, gram ग्राम, panchayat पंचायत, pur पुर, tehsil तहसील, tehsildar तहसीलदार, patwari पटवारी, sarpanch सरपंच, wal वाल, wala वाला, wati वती,
v बनाम, vs बनाम, versus बनाम, ors अन्य, others अन्य, other अन्य, anr अन्य, another अन्य, and व, etc आदि, alias उर्फ, urf उर्फ, late स्वर्गीय, mr श्री, mrs श्रीमती, ms सुश्री, miss सुश्री, dr डॉ., ltd लि., limited लिमिटेड, pvt प्रा., private प्राइवेट, co कं., company कंपनी, corporation निगम, llp एलएलपी, bank बैंक, finance फाइनेंस, insurance इंश्योरेंस, traders ट्रेडर्स, trading ट्रेडिंग, enterprises एंटरप्राइजेज, industries इंडस्ट्रीज, industry इंडस्ट्री, textiles टेक्सटाइल्स, textile टेक्सटाइल, builders बिल्डर्स, builder बिल्डर, brothers ब्रदर्स, bros ब्रदर्स, sons संस, steel स्टील, cement सीमेंट, motors मोटर्स, stores स्टोर्स, store स्टोर, hospital अस्पताल, school स्कूल, college कॉलेज, society सोसायटी, cooperative सहकारी, trust ट्रस्ट, government सरकार, govt सरकार, union यूनियन, state राज्य, municipal नगरपालिका, council परिषद, board बोर्ड, office कार्यालय, manager मैनेजर, director निदेशक, secretary सचिव, president अध्यक्ष, collector कलेक्टर, police पुलिस, station थाना, thana थाना, through जरिये, proprietor प्रोपराइटर, prop प्रो., firm फर्म, property संपत्ति, group ग्रुप, international इंटरनेशनल, national नेशनल, general जनरल, agency एजेंसी, agencies एजेंसीज, services सर्विसेज, service सर्विस, hotel होटल, marble मार्बल, granite ग्रेनाइट, minerals मिनरल्स, mines माइंस, medical मेडिकल, electricals इलेक्ट्रिकल्स, electric इलेक्ट्रिक, transport ट्रांसपोर्ट, jewellers ज्वैलर्स, constructions कंस्ट्रक्शंस, construction निर्माण,
court न्यायालय, courts न्यायालय, district जिला, sessions सत्र, session सत्र, civil सिविल, criminal फौजदारी, judge न्यायाधीश, magistrate मजिस्ट्रेट, judicial न्यायिक, chief मुख्य, additional अपर, addl अपर, senior वरिष्ठ, sr वरिष्ठ, junior कनिष्ठ, jr कनिष्ठ, division खंड, family पारिवारिक, commercial वाणिज्यिक, consumer उपभोक्ता, commission आयोग, forum मंच, labour श्रम, labor श्रम, revenue राजस्व, tribunal अधिकरण, accident दुर्घटना, claims दावा, claim दावा, motor मोटर, munsif मुंसिफ, special विशेष, spl विशेष, act अधिनियम, supreme सर्वोच्च, high उच्च, room कमरा, bench पीठ, link लिंक, camp कैंप, lok लोक, adalat अदालत, rent किराया, first प्रथम, second द्वितीय, third तृतीय, fourth चतुर्थ, number संख्या, no नं., of का, the , in में, for के लिए, to को, on पर, by द्वारा, with के साथ, from से, at पर, is है, not नहीं, or या, but लेकिन, was था, has है, have है, be होना, per अनुसार, as के रूप में,
argument बहस, arguments बहस, final अंतिम, evidence साक्ष्य, reply जवाब, rejoinder प्रत्युत्तर, order आदेश, orders आदेश, judgment निर्णय, judgement निर्णय, summons समन, summon समन, notice नोटिस, notices नोटिस, appearance उपस्थिति, service तामील, hearing सुनवाई, bail जमानत, charge आरोप, framing विरचना, frame विरचना, issues विवाद्यक, issue विवाद्यक, statement बयान, statements बयान, accused अभियुक्त, plaintiff वादी, defendant प्रतिवादी, petitioner प्रार्थी, respondent अप्रार्थी, applicant प्रार्थी, appellant अपीलार्थी, witness गवाह, witnesses गवाह, cross जिरह, examination परीक्षण, record रिकॉर्ड, records रिकॉर्ड, document दस्तावेज, documents दस्तावेज, papers कागज़ात, paper कागज़, file फ़ाइल, filing पेश करना, filed पेश किया, warrant वारंट, warrants वारंट, compliance पालना, report रिपोर्ट, misc विविध, miscellaneous विविध, admission एडमिशन, stay स्थगन, injunction निषेधाज्ञा, mediation मध्यस्थता, settlement समझौता, compromise राजीनामा, execution इजराय, appeal अपील, revision निगरानी, writ रिट, application प्रार्थना पत्र, amendment संशोधन, adjourned तारीख दी गई, adjournment स्थगन, adjournments स्थगन, next अगली, date तारीख, dates तारीखें, case केस, cases केस, matter मामला, dispute विवाद, suit वाद, decree डिक्री, disposed निस्तारित, dismissed खारिज, allowed स्वीकार, rejected अस्वीकार, withdrawn वापस लिया, pending लंबित, awaited प्रतीक्षित, waiting प्रतीक्षा, sent भेजा, received मिला, heard सुना गया, done हो गया, given दिया, taken लिया, submitted पेश किया, produced पेश किया, present उपस्थित, absent अनुपस्थित, time समय, sought मांगा, granted मंजूर, reserved सुरक्षित, further आगे, exparte एकतरफा, ex एकतरफा, inspection निरीक्षण, site मौका, plan नक्शा, survey सर्वे, commissioner कमिश्नर, copy नकल, copies नकलें, certified प्रमाणित, photo फ़ोटो, photos फ़ोटो, note नोट, draft ड्राफ्ट, drafting ड्राफ्टिंग, registration पंजीयन, registry रजिस्ट्री, agreement इकरारनामा, partnership साझेदारी, dissolution विघटन, consultation परामर्श, monthly मासिक, recovery वसूली, money रकम, loan ऋण, cheque चेक, bounce बाउंस, cash नकद, advance अग्रिम, fee फीस, fees फीस, payment भुगतान, paid दिया, balance बाकी, online ऑनलाइन, upi यूपीआई, stage चरण, stages चरण, one एक, two दो, three तीन, four चार, five पांच, plot प्लॉट, land भूमि, house मकान, shop दुकान, flat फ्लैट, boundary सीमा, wall दीवार, road सड़क, way रास्ता, divorce तलाक, maintenance भरण पोषण, custody अभिरक्षा, marriage विवाह, will वसीयत, partition बंटवारा, eviction बेदखली, tenant किरायेदार, landlord मकान मालिक, possession कब्जा, sale विक्रय, deed पत्र, gift दान, murder हत्या, theft चोरी, fraud धोखाधड़ी, fir एफआईआर, client मुवक्किल, clients मुवक्किल, lawyer वकील, new नया, old पुराना, fresh नया, urgent ज़रूरी, important ज़रूरी, rulings रूलिंग, ruling रूलिंग, ruilings रूलिंग, today आज, tomorrow कल, morning सुबह, evening शाम, january जनवरी, february फ़रवरी, march मार्च, april अप्रैल, may मई, june जून, july जुलाई, august अगस्त, september सितंबर, october अक्टूबर, november नवंबर, december दिसंबर, jan जन, feb फ़र, mar मार्च, apr अप्रैल, jun जून, jul जुलाई, aug अग, sep सित, sept सित, oct अक्टू, nov नव, dec दिस
`;

/** Several words that mean one thing. Longer ones come first. */
const PHRASES = `
additional district and sessions judge=अपर जिला एवं सत्र न्यायाधीश
additional district & sessions judge=अपर जिला एवं सत्र न्यायाधीश
district and sessions court=जिला एवं सत्र न्यायालय
district & sessions court=जिला एवं सत्र न्यायालय
district and sessions judge=जिला एवं सत्र न्यायाधीश
district & sessions judge=जिला एवं सत्र न्यायाधीश
chief judicial magistrate=मुख्य न्यायिक मजिस्ट्रेट
additional district judge=अपर जिला न्यायाधीश
motor accident claims tribunal=मोटर दुर्घटना दावा अधिकरण
high court=उच्च न्यायालय
supreme court=सर्वोच्च न्यायालय
final arguments=अंतिम बहस
final argument=अंतिम बहस
framing of charge=आरोप विरचना
framing of charges=आरोप विरचना
framing of issues=विवाद्यक विरचना
framing of issue=विवाद्यक विरचना
written statement=जवाब दावा
written arguments=लिखित बहस
plaintiff evidence=साक्ष्य वादी
plaintiff's evidence=साक्ष्य वादी
defendant evidence=साक्ष्य प्रतिवादी
defendant's evidence=साक्ष्य प्रतिवादी
defence evidence=साक्ष्य सफाई
prosecution evidence=साक्ष्य अभियोजन
cross examination=जिरह
service of summons=तामील समन
service of notice=तामील नोटिस
time sought=समय मांगा
reply awaited=जवाब की प्रतीक्षा
sent reply=जवाब भेजा
notice sent=नोटिस भेजा
state of rajasthan=राजस्थान राज्य
by cheque=चेक से
by cash=नकद
by upi=यूपीआई से
executive officer=अधिशाषी अधिकारी
waiting for papers=कागज़ात की प्रतीक्षा
west bengal=पश्चिम बंगाल
civil lines=सिविल लाइंस
power house=पावर हाउस
state of=राज्य
union of india=भारत संघ
and others=व अन्य
& others=व अन्य
and ors=व अन्य
& ors=व अन्य
and anr=व अन्य
& anr=व अन्य
and another=व अन्य
& another=व अन्य
v/s=बनाम
s/o=पुत्र
w/o=पत्नी
d/o=पुत्री
r/o=निवासी
c/o=द्वारा
m/s=मैसर्स
u/s=धारा
`;

const words = new Map(WORDS.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => {
  const at = x.indexOf(' ');
  return at < 0 ? [x, ''] : [x.slice(0, at), x.slice(at + 1)];
}) as [string, string][]);

const phrases = [
  ...PHRASES.trim().split('\n').map((l) => l.split('=') as [string, string]),
  // The words of the court known to the search
  ...TERMS.trim().split('\n').map((l): [string, string] => {
    const [en, hi] = l.split('=');
    return [en, hi.split(',').find((x) => /[\u0900-\u097f]/.test(x)) ?? ''];
  }).filter(([en, hi]) => hi && (en.includes(' ') || !words.has(en))),
].sort((a, b) => b[0].length - a[0].length);
const phrase = new RegExp(`(?<![A-Za-z])(?:${phrases.map(([en]) => en.replace(/[.*+?^$()[\]\\/]/g, '\\$&').replace(/ /g, '\\s+')).join('|')})(?![A-Za-z])\\.?`, 'gi');
/** The first of two is the one written here for names and purposes */
const meaning = new Map([...phrases].reverse());

const LETTERS = 'ए बी सी डी ई एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'.split(' ');
const spell = (w: string) => [...w.toLowerCase()].map((c) => LETTERS[c.charCodeAt(0) - 97]).join('');

/** Ends that carry their own spelling: Ganesh+pura, Khem+chand, Kishan+lal */
const ENDS = ('singh kumar kumari prakash chandra chand narayan shankar kishore kishor krishna mohan nath lal ram raj das dev devi pal mal bai dutt karan sharan wala wal wati want pur garh nagar ganj abad ' +
  'pura dan veer deep jeet kant swaroop niwas bala rani das').split(' ');
const TAILS: Record<string, string> = { mal: 'मल', lata: 'लता', pura: 'पुरा', wara: 'वाड़ा', want: 'वंत', wati: 'वती', wal: 'वाल', wala: 'वाला', kant: 'कांत', dan: 'दान', sharan: 'शरण', niwas: 'निवास', endra: 'ेंद्र', indra: 'िंद्र', eshwar: 'ेश्वर', ani: 'ानी', iya: 'िया', awat: 'ावत' };

const CONSONANTS: [string, string][] = [
  ['chchh', 'च्छ'], ['cchh', 'च्छ'], ['chh', 'छ'], ['ksh', 'क्ष'], ['tth', 'त्थ'], ['ddh', 'द्ध'], ['sch', 'श'], ['gy', 'ज्ञ'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['ck', 'क'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['f', 'फ'], ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['z', 'ज़'], ['q', 'क'], ['x', 'क्स'],
];
/** [letters, sign after a consonant, letter by itself] */
const VOWELS: [string, string, string][] = [
  ['aa', 'ा', 'आ'], ['ai', 'ै', 'ऐ'], ['ay', 'य', 'अय'], ['au', 'ौ', 'औ'], ['ou', 'ौ', 'औ'], ['ee', 'ी', 'ई'], ['ea', 'ी', 'ई'], ['ie', 'ी', 'ई'], ['oo', 'ू', 'ऊ'], ['a', '', 'अ'], ['i', 'ि', 'इ'], ['u', 'ु', 'उ'], ['e', 'े', 'ए'], ['o', 'ो', 'ओ'],
];

/** By sound alone, for names that are not in the list */
function sounds(w: string): string {
  let out = '', i = 0, vowels = 0;
  let prev = ''; // '' at the start, c after a consonant, v after a vowel
  let last = '';
  while (i < w.length) {
    const rest = w.slice(i);
    const v = VOWELS.find(([en]) => rest.startsWith(en) && !(en === 'ay' && /^ay[aeiou]/.test(rest)));
    if (v) {
      let [en, sign, own] = v;
      const after = rest.slice(en.length);
      const end = !after;
      if (en === 'a') {
        // Long at the end (Kavita), in a word of one beat (Ram), and in the last beat before r, sh, v, d (Kumar, Prakash)
        const alone = vowels === 0 && /^[^aeiou]+$/.test(after) && /^(?:[^aeiouhy]|[kgcjtdpbs]h)$/.test(after);
        const close = vowels > 0 && /^(?:r|sh|v|d|j|k)$/.test(after);
        if (end || alone || close || (!vowels && !out && /^[^aeiou]h?[aeiou]/.test(after) && /^(?:sh|s)/.test(after))) [sign, own] = ['ा', 'आ'];
      } else if (end && en === 'i') [sign, own] = ['ी', 'ई'];
      else if (end && en === 'u') [sign, own] = ['ू', 'ऊ'];
      else if (end && en === 'ai') [sign, own] = ['ाई', 'आई'];
      out += prev === 'c' ? sign : own;
      prev = 'v';
      vowels++;
      i += en.length;
      continue;
    }
    if (rest === 'y' && prev === 'c') { out += 'ी'; break; }
    // A nasal before a consonant is a dot
    if (prev === 'v' && (/^n(?:[kgcjtdszvw]|ch)/.test(rest) || /^m[pb]/.test(rest)) && !/^nh/.test(rest)) { out += 'ं'; i++; continue; }
    const c = CONSONANTS.find(([en]) => rest.startsWith(en));
    if (!c) { i++; continue; }
    let hi = c[1];
    if (c[0] === 'c' && /^c[eiy]/.test(rest)) hi = 'स';
    // Joined at the start of a word, before y and r, after r, and when doubled
    if (prev === 'c' && (vowels === 0 || /^[yr]$/.test(c[0]) || last === 'r' || c[0] === last || /^(?:st|kt|pt|shv|shw|sht|sm|shn|sth|kl)/.test(last + c[0]))) out += '्';
    out += hi;
    prev = 'c';
    last = c[0];
    i += c[0].length;
  }
  return out;
}

const known = (w: string) => words.get(w) || undefined;

function name(w: string): string {
  const whole = known(w);
  if (whole) return whole;
  for (const end of ENDS)
    if (w.endsWith(end) && w.length > end.length + 1) {
      const start = w.slice(0, -end.length);
      if (/[aeiou]/.test(start) && !(end.length < 4 && start.length < 3)) return joinable(start) + (TAILS[end] ?? known(end) ?? sounds(end));
    }
  for (const [end, hi] of Object.entries(TAILS)) if (w.endsWith(end) && w.length > end.length + 1 && /[^aeiou]$/.test(w.slice(0, -end.length)) && /[aeiou]/.test(w.slice(0, -end.length)))
    return sounds(w.slice(0, -end.length)) + hi;
  return sounds(w);
}
const joinable = (w: string) => known(w) ?? sounds(w);

let fixed = new Map<string, string>();
const made = new Map<string, string>();

/** The spellings put right by hand, English word to Hindi word */
export function setSpellings(list: [string, string][]) {
  if (list.length === fixed.size && list.every(([a, b]) => fixed.get(a) === b)) return;
  fixed = new Map(list);
  made.clear();
}

/** One word in Hindi letters */
function word(w: string, mixed: boolean): string {
  const low = w.toLowerCase();
  const own = fixed.get(low);
  if (own) return own;
  if (words.has(low)) return words.get(low)!;
  // MJM, SBI: letter by letter. In a text all in capitals only when it cannot be a name.
  if (w.length === 1 || !/[aeiouy]/i.test(w) || (w.length < 5 && w === w.toUpperCase() && mixed)) return spell(w);
  return name(low);
}

/** A text in Hindi letters, whatever the app's language is */
export function inHindi(text: string): string {
  if (!/[A-Za-z]/.test(text)) return text;
  const ready = made.get(text);
  if (ready !== undefined) return ready;
  const mixed = /[a-z]/.test(text) || /^[^a-z\s]*$/.test(text);
  const out = text
    .replace(phrase, (m) => {
      const key = m.toLowerCase().replace(/\s+/g, ' ');
      // A word put right by hand is not taken for a word of the court
      if ([...fixed.keys()].some((w) => key.split(/[^a-z]+/).includes(w))) return m;
      return meaning.get(key) ?? meaning.get(key.replace(/\.$/, '')) ?? m;
    })
    .replace(/(?<![A-Za-z])((?:[A-Za-z]\.\s?)+)(?=[A-Za-z\u0900-\u097f]|\s|$|[,)])/g, (m) => m.replace(/[A-Za-z]/g, (l) => spell(l)))
    .replace(/[A-Za-z]+('s)?\.?/g, (m) => {
      const w = m.replace(/('s)?\.?$/, '');
      const hi = word(w, mixed);
      return hi + (m.endsWith('.') && w.length > 3 && !hi.endsWith('.') ? '.' : '');
    })
    .replace(/&/g, 'व').replace(/ {2,}/g, ' ').trim();
  if (made.size > 20000) made.clear();
  made.set(text, out);
  return out;
}

/** What he typed, as this language shows it. Only for showing: forms and saving use the text itself. */
export const own = (text: string) => (getLang() === 'hi' ? inHindi(text) : text);
