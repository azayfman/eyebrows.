// Made by scripts/districts.mjs from GeoNames (CC BY 4.0), OpenStreetMap (© OpenStreetMap contributors, ODbL) and Wikidata (CC0). Names in
// the list of cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country. "@40.71/-73.79": the other
// one is as far north. "~hghh": the squares around it, see patch() in geo.js, that lie in another town and not in this city.
export const DISTRICTS = `
's-Hertogenbosch|NL|Maaspoort
Abbotsford|CA|Townline
Aberdeen|GB|Nigg
Abidjan|CI|Koumassi;Abobo;Marcory
Abu Dhabi|AE|Khalifah A City;Musaffah;Mohammed Bin Zayed City
Accra|GH|Teshi Old Town;Nungua;Osu;Awoshi;New Achimota
Adana|TR|Kireçocağı
Adelaide|AU|Morphett Vale;Paralowie;Parafield Gardens;Adelaide city centre~ek
Adıyaman|TR|Altınşehir
Agadir|MA|Dakhla
Agano|JP|Suibara~hnilimjkkjlhlimgmh
Ajman|AE|Al Ḩamīdīyah~cgchdieiejfjfkglhmim;Ar Rumaylah~figg;Al Jurf
Akiruno|JP|Itsukaichi~chcidgeffkihjgkf
Al Farwānīyah|KW|Ar Rābiyah
Alanya|TR|Konaklı;Cikcilli
Algiers|DZ|Rais Hamidou
Almada|PT|Piedade
Alor Setar|MY|Anak Bukit~jikh
Amadora|PT|Olival~gghgifigiijfjgjhkfkgkhlgmg;Falagueira~ihjg;Damaia~gihijh;Buraca~ghgihiii;Alfornelos~hhihjg;Alfragide~ghgihghi
Amakusa|JP|Ushibukamachi~cjckdkdlelem;Hondomachi-hondo
Amami|JP|Naze
Amersham|GB|Amersham on the Hill~ih
Amman|JO|Wādī as Sīr~jg;Umm as Summāq;Khuraybat as Sūq;Ḩayy Khildā~hfif;Ḩayy al Quwaysimah;Al Jubayhah~jlkllkllmimjmkmlnhninj;Ṣuwayliḥ~ifjejfjgkekflelflkmjmk;Marj Al Hamam
Ampang|MY|Taman Melawati~hhhihjihiiijikilimjgjhjijjjkjljmkgkhkikjkkklkmlhliljlkllmhmimjmknhninj
Amsterdam|NL|Osdorp~gfgghehf;Jordaan;Amsterdam-Zuidoost~cidhdidjefeiejfffhfifjgfgihfigiijj;Noord;Amsterdam Nieuw-West~hf;Amsterdam-Oost~gh;Amsterdam-Centrum;Amsterdam-Zuid~gg;Amsterdam-West
Angeles City|PH|Santol~gehcibicidjcjdjejfjgjhjijjkckdke
Ankara|TR|Etlik;Batikent~nf;Çankaya;İncirli
Anshan|CN|Jiupu~ecfcfdgc
Antakya|TR|Narlıca
Antalya|TR|Muratpaşa
Antibes|FR|Juan-les-Pins
Antwerp|BE|Wilrijk~fhgh;Merksem~hh;Hoboken~ffifig;Ekeren~hjiiij;Deurne~gjhj;Borgerhout;Berchem
Aomori|JP|Namioka~emfcfdfefgfhfigbgcgdgehchdheicidiejdjejfkekfkglflgmg
Ar Rayyān|QA|Farīj al Amīr~hhih
Arequipa|PE|Ciudad Satelite~hg;Selva Alegre
Arnsberg|DE|Neheim~ehgdhdidjdkekfkglh
Arujá|BR|Bairro da Penha~emflglhkijjikhkildlglhmemfmgmh;Bairro Parque Nossa Senhora do Carmo~djdkeheiejelfffmgnhm
Arāk|IR|Karahrūd
Asakuchi|JP|Kamogatachō-kamogata~dghfieifjfllmk
Asakura|JP|Amagi~eghfhgifigjejfjgkekfkglflglh
Atyrau|KZ|Balykshi
Auckland|NZ|North Shore;Manukau City;Mangere;Avondale;Takanini;Mangere East;Papatoetoe;Otahuhu;Manurewa;Otara;New Lynn;Epsom;Mount Eden;Titirangi;Remuera;Massey East;Te Atatu Peninsula;Te Atatu South;Lincoln;Henderson;Massey
Austin|US|Jollyville~hbhchdhkidieijikjhjijj;University of Texas
Avon|US|Avon Center~fhfijijj
Azumino|JP|Toyoshina~dhfjgkhlhmim;Hotaka~gn
Ağrı|TR|Fırat
Bacolod City|PH|Sumag~eiejekfifjfkflghgigjgkicidjc
Badalona|ES|Llefià~ih
Baghdad|IQ|Sadr City
Baku|AZ|Zabrat;Qaraçuxur;Sabunçu;Lokbatan;Yeni Suraxanı;Bilajari;Amirdzhan;Bakıxanov
Balashikha|RU|Zheleznodorozhnyy~eheiejekfffh;Zarya~dgdhfihihjihiijh
Baltimore|US|Frankford@39.33~fiii
Bamako|ML|Kalaban-Koro;Kabala
Bandō|JP|Iwai~efeifiij
Bangkok|TH|Ban Khlong Bang Bon~eefdfefffggegfgg;Yan Nawa~fifjgihi;Thon Buri;Taling Chan~jfjgjh;Samphanthawong;Rat Burana;Pom Prap Sattru Phai;Phra Khanong~egehfggg;Phasi Charoen;Nong Khaem~gfgghehfhgieifigjejfjgkekfkglelfme;Nong Chok~cjckdkdlelemflfmgegkglgmhkhlhmikilimjkjljmkkklkmlkllmhmimj;Makkasan;Khlong San;Dusit;Chong Nonsi~ejfifjgigjhi;Ban Tha Kham;Ban Samae Dam~cfcgchcidfdgdhdiefegeheifffgfhgegfggghhehfhghhieifig;Ban Khlong Prawet~ckdjdkekfk;Ban Khlong Bang Ramat~jgjh;Bang Rak;Bangkok Yai;Bangkok Noi;Bang Khun Thian;Bang Khlo;Bang Kapi;Bang Phlat~ig;Bang Na~djdkdleiejekelfgfhfifjfkflfmgegfggghgigjgkglgmhe;Ban Bang Bamru~ih;Din Daeng;Bang Sue~jh;Khlong Toei~ehfhgg;Lat Krabang~dedfeeefegehfffgfhfigfggghgigjhmim;Bang Khae;Bang Kho Laem;Bueng Kum;Chatuchak~if;Chom Thong;Huai Khwang;Khan Na Yao;Lak Si~gfhfifigihjfjgjhjikgkh;Lat Phrao;Pathum Wan;Phaya Thai;Ratchathewi;Sai Mai~ifigiiijikiljejfjgjhjijjjkjlkfkgkhkikjkklglhliljlk;Saphan Sung;Sathon;Suan Luang;Thawi Watthana~fegcgdhchdicifigihiiijjejfjgjhjijjkekfkgkhkildlelflglhmf;Thung Khru~chcidhdieheiejfgfhfifjgigjhihjhkii;Wang Thonglang;Watthana;Ban Khlong Bang Phran;Ban Lak Song;Khwaeng Bang Khae;Bang Bon;Phra Nakhon;Sathorn;Bangkok Riverside;Huamak;Latkrabang~bgcgchdgdhdiegeheifgfhfi;Sam Sen Nai;Inner Huai Khwang;Khetsamsenok;Chorakhe Bua;Chan Kasem;Khwaeng Bang Plat~ih;Khlong Sam Wa~fkkgkhki;Bang Bon Nuea~dfeeefegfefffgfhgegfgghehfieif;Bangbontai~eefdfefffggegfgghehf;Khlong Chan;Bang Khae Nuea;Bang Phai;Tha Raeng;Anusawari~ifjfjgjhkfkg;Bang Kho Laem subdistrict;Bang Yi Khan;Bang Sue subdistrict~jh;Wong Sawang~gghhigihii;Ban Chang Lo;Bang Khun Si;Arun Amarin;Wat Tha Phra;Khlong Kum;Lat Yao@13.85~hfjg;Sena Nikhom;Chomphon;Chatuchak subdistrict~ig
Baotou|CN|Donghe~lkllmj;Hondlon;Qingshan
Barcelona|ES|Sants~fggg;Sant Andreu;La Sagrera;Sant Pere, Santa Caterina i La Ribera;Horta~hfhgigih;Gràcia;el Raval;el Clot;la Barceloneta;Nou Barris~ifig;Eixample;Les Corts~ghig;Sarrià-Sant Gervasi~jfjg;Horta-Guinardó~if;Sants-Montjuïc;Sant Martí~hi;Ciutat Vella;Barri Gòtic;Poble Sec;Hostafrancs~gg;La Bordeta~gghg;La Bonanova~hgifjgjh;Las Tres Torres~hgifjgjh;el Poblenou~ii;El Carmel~ieif;Fort Pienc;Dreta de l'Eixample;Vallcarca~ifigjg;Sagrada Família;Sant Martí de Provençals~hi;Sarrià~hgifjfjgjh;l'Antiga Esquerra de l'Eixample;el Baix Guinardó;la Prosperitat~ig;el Putxet i el Farró~jfjg;Provenals del Poblenou~hi;Sant Antoni;la Vila de Gràcia;la Nova Esquerra de l'Eixample;Porta~ig;Sants - Badal~fhgh;la Maternitat i Sant Ramon~ghhgig;Sant Gervasi - Galvany;el Camp d'en Grassot i Gràcia Nova;la Marina de Port~ehgghg;Vilapicina i la Torre Llobeta~hfig;el Camp de l'Arpa del Clot;Navas;la Guineueta~hfifig;les Roquetes~hfhgigih;la Verneda i la Pau~hi;el Turó de la Peira~hfifig;el Besòs i el Maresme~hh;el Guinardó;Barri de Sant Andreu;Barri de les Corts~gg
Bargny|SN|Bargny Guèdj~hjii;Bargny Ngoude~igijki
Bari|IT|Carbonara di Bari~efgfgi;San Paolo~gfgggh
Barnaul|RU|Novosilikatnyy
Bartlett|US|Ellendale
Basildon|GB|Pitsea~hj
Basrah|IQ|Al Hārithah
Beibei|CN|Dongyang@29.83~kh;Longfeng@29.82
Beijing|CN|Tongzhou~gmhmimjmklkm;Daxing@39.74~gdhdidjdkckd
Beirut|LB|Ra’s Bayrūt
Bel Air South|US|North Bel Air
Belgrade|RS|Zemun;Novi Beograd
Ben Arous|TN|Boumhel El Bassatine~if
Benalmádena|ES|Arroyo de la Miel~ihjgjh
Bengaluru|IN|Yelahanka~kmlkmfmgmj;koppana Agrahara~gdgegfgghfhjhkhlhmijikiliminjjjk;Electronic City Phase I~fggdgegfgghfhjhkhlhmiiijikilimjjjk
Bergen|NO|Nesttun;Åsane;Ytrebygda
Berlin|DE|Zehlendorf~gh;Wittenau~kj;Wilmersdorf;Wilhelmstadt~gfgg;Westend;Weißensee;Wedding;Tempelhof;Tegel;Steglitz;Staaken~ecedeefdfefffgfhgegfhfigjg;Schöneberg;Schmargendorf;Rummelsburg;Rudow~eifhfi;Reinickendorf;Prenzlauer Berg;Pankow;Oberschöneweide;Niederschönhausen;Neukölln;Moabit;Marzahn~iiijjjkjkklhliljlk;Märkisches Viertel~kh;Marienfelde~egfgfhgg;Mariendorf;Mahlsdorf~gigjhj;Lichterfelde~fi;Lichtenrade~fefffgfhfifjgegfgigj;Lichtenberg;Lankwitz~fh;Kreuzberg;Köpenick;Berlin Köpenick~dl;Kladow~gfhdhehfibicidieifjbjcjdjejfjgkf;Kaulsdorf~gj;Karow~hkhlijjfjgjikfkh;Karlshorst;Johannisthal;Hermsdorf~jijjkj;Hellersdorf~ihiiijjijjkikjliljlk;Heiligensee~gfhfigihjh;Heerstraße;Haselhorst;Hakenfelde~jg;Gesundbrunnen;Frohnau~hgigihijikjjjk;Friedrichshain;Friedrichshagen~dkdlelgmhlhmhnijikilimjijj;Friedrichsfelde;Friedenau;Dahlem;Charlottenburg;Buckow~fhfi;Französisch Buchholz~kfkhkilh;Britz;Biesdorf;Baumschulenweg;Altglienicke~dgdhdiefegeheiejekfffgfj;Adlershof;Gropiusstadt~ei;Charlottenburg-Nord;Mitte;Spandau~jh;Treptow;Falkenhagener Feld~hgigjgji;Neu-Hohenschönhausen~kjkk;Alt-Hohenschönhausen;Fennpfuhl
Bhopal|IN|Kolar~bhcecgchci
Bhātpāra|IN|Shyamnagar
Bilbao|ES|Santutxu~hi
Bilāspur|IN|Lingiādīh;Tifrā
Birmingham|GB|Aston;Acocks Green~ghgihjhkhlijikjj;Bartley Green~egeheiejfeffgfggghhgigjgjh;Washwood Heath~fjfkgjhihj
Bissau|GW|Reino de Bandim;Quelele;Plaque;Contumo;Bairro Militar;Belem;Luanda;Missira;Sintra-Nema;Santa-Luzia
Blantyre|GB|High Blantyre
Bochum|DE|Bochum-Werne~hiihjh;Wattenscheid~efegfffggfhfigjhji;Querenburg~eifhfigihi;Langendreer~egehfgfhggghhihjhkiiij;Harpen~hiiijh
Bogotá|CO|Kennedy
Bohumín|CZ|Starý Bohumín~ff
Bonn|DE|Bonn Hardtberg~fefffggfgghehf
Boston|US|Allston~gghhigihjg;Ashmont~ghgihjijik;Back Bay~hgih;Brighton@42.35~gggihgihii;Charlestown~hgihii;Dorchester~hjhk;East Boston~igih;Hyde Park@42.26~egeheifgfhfigi;Jamaica Plain~hg;Mattapan~ghhhhihj;Orient Heights~ghhihjhkihiiijikji;Roslindale~heig;Roxbury Crossing~hg;South Boston~fifj;West Roxbury~gfif;Fenway/Kenmore~gghg;Mission Hill~gghghhih
Brasília|BR|Núcleo Bandeirante~egfgfhggghgihijg;Guará@-15.81~fg;Taguatinga~gfgggh;Vicente Pires~gikekfle;Sudoeste/Octagonal;Lago Sul~cidhdiehei;Lago Norte~jjkh;Setor Complementar de Indústria e Abastecimento~jd;Cruzeiro@-15.79;Plano Piloto
Bratislava|SK|Vrakuňa~jl;Staré Mesto;Podunajské Biskupice~jl;Petržalka;Karlova Ves;Dúbravka;Devínska Nová Ves;Dlhé diely
Breda|NL|Hoge Vucht
Bremen|DE|Vegesack~egffgegfgghdhehfhgicidieiiijjhjijjjkkj;Burglesum~edhkigihiiijjgjhjikgkh
Brentwood|US|Brentwood Estates~glhl
Brisbane|AU|Eight Mile Plains;Coorparoo;Capalaba~bichcicjdhdiegeh;Albany Creek~ldlelf;Springfield Lakes~bhbicfcgchcicjckdgdhdidjdkdlegeheiejekelemfifjfkflfmgigjgkglhihjhkiiij;Bracken Ridge~jfjgjhjjjkkhkikjkm;Kallangur~fcfdfefffgfhfigcgdgegfgggigjgkglhchdhehfhjhkifigiijh;The Gap;Carindale;Redbank Plains;Alexandra Hills~chcidh;Calamvale~cgchcidgdhdiefegeheifffgfhfi;Forest Lake~cjdidjeheiejfgfhfifjgfgggh;Sunnybank Hills~dheh
Brno|CZ|Židenice;Žabovřesky;Líšeň;Královo Pole;Bystrc;Brno střed
Brownsburg|US|Fairfield Heights~dlekelfhfifkflgmhmimjlkk
Brugge|BE|Sint-Kruis;Sint-Andries~gf;Assebroek~figggh
Brussels|BE|Woluwe-Saint-Lambert~ih;Watermael-Boitsfort;Uccle~gghf;Schaerbeek~hjjgjh;Saint-Josse-ten-Noode;Saint-Gilles;Molenbeek-Saint-Jean;Koekelberg~jgji;Jette~ifjfjhji;Ixelles;Ganshoren~ifigjfjgji;Forest~gg;Evere~hijfjg;Etterbeek;Berchem-Sainte-Agathe~hfhgifigihjgjh;Auderghem~gjhi;Anderlecht~fg
Bucharest|RO|Sector 1~ifikjgjkkglh;Sector 2~hjjh;Sector 3~fjhj;Sector 4~fifjgjhi;Sector 5;Sector 6
Budapest|HU|Zugló;Újpest;Sashalom~jijj;Rákosszentmihály~jjjkki;Rákospalota~gkhjhkii;Rákoskeresztúr~gigjkhkili;Pestlőrinc~gihj;Pesterzsébet;Pest;Óbuda;Naphegy;Mátyásföld~ijikjjjkkhkikjkklilj;Lágymányos;Kőbánya;Kispest;Kelenföld;Ferencváros;Erzsébetváros;Budafok~eg;Buda;Békásmegyer~ieifjhji;Angyalföld;Újpalota~ijjijj;Budapest V. kerület;Budapest XII. kerület;Budapest XI. kerület;Budapest VIII. kerület;Budapest VI. kerület;Budapest XIII. kerület;Budapest IV. kerület;Budapest XV. kerület~ijji;Budapest XVI. kerület~jijj;Budapest XIX. kerület;Budapest XVIII. kerület;Budapest XXIII. kerület~fjgfgghg;Budapest XXII. kerület;Budapest XXI. kerület~eh;Budapest XX. kerület;Budapest XVII. kerület~fifjjhjiki;Budapest III. kerület;Budapest II. kerület;Budapest I. kerület;Józsefváros;Csepel-Királyerdő~fgfhgh;Csepel-Csillagtelep~fffgfhfigi;Középső-Ferencváros;Óhegy;Újlipótváros;Alsórákos;Káposztásmegyer~gjhiihiijg
Buenos Aires|AR|Villa Ortúzar~hf;Villa Lugano~dgegehfffgfhfigfgggigjhfif;Retiro;Palermo;Colegiales;Boedo;Belgrano;Barracas~hi;Balvanera;Villa Santa Rita~jf
Burgos|ES|Gamonal
Burnaby|CA|Metrotown~dgdhegehfggg;Edmonds~fffgghgihi;Lougheed~ghhhhiiijhkh;Maywood~dgdhegehfggg
Bursa|TR|Nilüfer~lglhmhmi
Busan|KR|Gijang
Bydgoszcz|PL|Fordon~ehfifjgjgkglgmhkhlhmhn
Büyükçekmece|TR|Tepecik~kekfmhnj;Mimarsinan
Bāghestān|IR|Sa‘īdābād~gkhkhlikjgjhjikgkh
Cabo San Lucas|MX|Colonia del Sol
Caboolture|AU|Morayfield
Cabuyao|PH|Mamatid~edeeeffdfefffggfggghgigjgkhihjhkhlikilimjkjljmklkmllmk
Cagayan de Oro|PH|Bugo~cjdjdkejekelfjfkflfmgjgkglhlhmilimjm;Balulang
Cairo|EG|Heliopolis~jgkikj;Madīnat an Naşr;Ḩadā’iq al Qubbah;Būlāq Abū al ‘Ilā~gegfggheiejfjg
Calgary|CA|Coventry Hills~kgkhkikjkkklkmlelf;Edgemont;Evergreen;McKenzie Towne~iminjl;Panorama Hills~lh;Saddle Ridge~flgmmhmi;Taradale~eifjgkglhlhm;Tuscany~hcidjdkdkeleme;Evanston~limgmhnf;Cranston~dddedfdgdhdidjdkdlefegeheiejekel;Auburn Bay~cjdddedfdgdhdidjdkdleeefegeheiejekkl;Beltline;Centre City
Caloocan|PH|Bagong Barrio~figihiigihjh;Bagong Silang~figfgkhfhihjhkhligihiiijikiljjjkjl
Cambridge|CA|Hespeler~kikjlh;Christopher-Champlain;Fiddlesticks
Campinas|BR|Souzas~dkeheiejekfgfhfi
Candelaria|PH|Malabanban Norte~hjijjjkj
Cape Town|ZA|Muizenberg;Lansdowne;Athlone;Rondebosch;Retreat
Caracas|VE|Petare;Los Dos Caminos;Chacao;Caucagüito;Baruta;El Cafetal;La Dolorita
Carrara|IT|Marina di Carrara~gj
Cartagena|ES|Barrio de Peral;Atamaría~gfhflk
Cascais|PT|Monte Estoril
Casoria|IT|Arpino~fhgihihj
Castelló de la Plana|ES|El Grao~fffg
Cebu City|PH|Apas~gihihj
Centennial|US|Castlewood~jg;Southglenn~ghhfhgig
Central Coast|AU|Umina Beach~dddedfdgdhecedeefcfdge
Chahārbāgh|IR|Malekābād~ehfj
Chandigarh|IN|Mani Mājra~ghhihjhkhliiijikiljijjjkkikjli
Changsha|CN|Leifeng
Changshou|CN|Yanjia;Duzhou;Jiangnan~dgdheheifj
Charleroi|BE|Montignies-sur-Sambre~gihi;Marcinelle;Marchienne-au-Pont~jf;Jumet~ikkhki;Gilly~hiiiji
Chattanooga|US|East Brainerd~gehf
Chennai|IN|Tiruvottiyūr;Saint Thomas Mount;Manali~jfkh;Kattivākkam~ieifjfjgjhkgkhlhlimi;Chetput@13.07;Ambattur~fggghgigjgjikg;Alandur;Madhavaram;Maduraivayal~gfhf;Porur~ggigjg;Mugalivakkam~ghhgig;Virugambakkam;Madipakkam~gghg;Ullagaram~gg;Perungudi;Kotivakkam;Kullattūr~hfig;Nalambūr~gfhf;Nerkunram;Sholinganallur~cfcgchcidedfdgdheeefegehfefffgfhfigegfhfig;Neelankarai;Injambakkam;Palavakkam;Valasaravakkam~hf;Maduravoyal~gghgig;Meenambakkam~gh;Pallikaranai;Jalladiampet~dfefegfgfh;Mathur~jgkgkhki;Puzhal~gfhdhehfifjhki;Ramapuram
Chernihiv|UA|Masany;Desnyanskyi;Novozavodskyi
Chernivtsi|UA|Pivdennyi Masyv
Chiba|JP|Makuhari~cdcecfddedfdfegdgehehf
Chicago|US|Albany Park;Ashburn@41.75~gghfif;Avondale@41.94;Belmont Cragin~fhig;Bridgeport@41.84;Brighton Park~hf;Chatham;Chicago Lawn;Douglas@41.83;East Garfield Park;Edgewater@41.98~iijijjjkkkll;Englewood@41.78;Gage Park;Grand Boulevard;Hyde Park@41.79;Irving Park;Kenwood;Lincoln Park@41.92;Lincoln Square;Logan Square;Lower West Side;McKinley Park;Morgan Park~gfgg;Mount Greenwood~fhgfhgig;Near North Side;Near South Side;New City@41.81;North Center;North Lawndale;Portage Park~hehf;Rogers Park~gihihjhkigihiiijikjijjjkjlkikjkkklljlk;South Chicago~ejfjfkflglgm;South Lawndale~ff;South Shore;Uptown~jikjkk;West Elsdon~heifig;West Englewood;West Garfield Park;West Lawn~gg;West Ridge~if;West Town;Woodlawn@41.78;Chicago Loop;Greater Grand Crossing;Auburn Gresham
Chieti|IT|Chieti Scalo
Chikusei|JP|Shimodate
Chilliwack|CA|Vedder Crossing~fbgbhb;Chilliwack-Downtown
Chisinau|MD|Rîşcani;Ciocana;Buiucani~fghgif;Sectorul Botanica~fhgh;Centru
Cholula|MX|Santiago Momoxpan~gigjhihj
Chongqing|CN|Yudong;Yuanyang@29.67;Shuitu~gehf;Jiangbei;Caijiagang~ieifjf;Banan;Huimin@29.46;Tongjiaxi;Lijia;Shuangfengqiao;Huixing;Cuiyun;Jieshi@29.39;Shuanglonghu
Ciudad Benito Juárez|MX|Jardines de la Silla~bhbicecfcgchdddedfdgedeeeffdfeffgehfhghhifigihjgjhjikhkilhli
Cleveland|US|Collinwood~ghgigjhghjhkigjgjhkglg;Glenville@41.53~fiji;Hough~gj;Detroit-Shoreway~fh;Clark-Fulton~fg
Coatzacoalcos|MX|Fraccionamiento Ciudad Olmeca~dfdgdhdidjdkedegeheifgfh
Coimbatore|IN|Tudiyalūr;Singānallūr;Irugūr;Vadavalli~ib;Vilankurichi;Vīrakeralam;Idaiyarpālaiyam;Chinnavādampatti;Vellakkinar;Srvanampatti;Kālappatti;Kurichchi;Kuniyamuttūr;Rāmachettipālaiyam
Coimbra|PT|São Martinho do Bispo;Santo António dos Olivais
Conakry|GN|Dixinn;Camayenne
Copenhagen|DK|Vanløse~gggihghiif;Valby~hhih;Indre By
Coquitlam|CA|Cariboo~ggghhgigjgjhjikgkhlh;Maillardville~ghgihfhg;Westwood Plateau~hfhghmhniekdldleme;Central Coquitlam~ifigjfjgkf;Coquitlam Town Centre~figiigim;Coquitlam West~fhgghgigihiijgjhkhmg
Cork|IE|Douglas;Ballincollig
Courbevoie|FR|La Defense~ghhghhigih
Cusco|PE|Wanchaq;Santiago
Cutler Bay|US|Cutler Ridge~ig
Cần Thơ|VN|Cái Răng;Bình Thủy
Da Nang|VN|An Hải;Thanh Khê~gb;Cẩm Lệ~gcgdgegf;Sơn Trà;Hòa Cường~fcfdfefffggcgdgehcic
Daisen|JP|Ōmagari~ch
Dakar|SN|Yoff;Le Plateau
Dalian|CN|Dalianwan~elemflfmglgmgnhkhlhmhnijikiliminjijjjkjljm
Daqing|CN|Fendou;Longfeng@46.53
Dar es Salaam|TZ|Magomeni
Darmstadt|DE|Arheilgen~ggjf
Dartmouth|CA|Woodlawn~djeiejfilgmgnhni
Date|JP|Yanagawamachi-saiwaichō~khlelflglhli;Hobaramachi~dheg
Dazu|CN|Longgang@29.70
Delhi|IN|Samālka~fffggegfggghhdhe;Narela~hdheidieifigjdjejfjgjhkdkekfkgkhlflglhmh;Nāngloi Jāt;Najafgarh~hc;Karol Bāgh;Dera Māndi~bhbicgchcidfdgdhdieeefegeheifefffgfhfigegf;Delhi Cantonment;Chhatarpur@28.50;Bawāna~fdgchcidjejhkfkgkhlflg;Alīpur;Jharoda Kalān~ecedfcfdgcgdgegfgghchdhehfifig;Roshanpura~di;Dīndārpur~di;Pehlādpur Bāngar;Siraspur;Kādīpur;Libāspur;Burāri~hjijjjjkkj;Karāla~jd;Auhammadpur Mājri~jd;Rāni Khera;Begampur;Pūth Kalān;Kamaruddinnagar;Mūndka;Bakarwāla;Nilithi;Bāprola;Hashtsāl;Rijokri~fffggfgg;Kāpas Herd~ehfgfhfigdgegfhdhe;Malakpur Kohi Rangpur;Kirāri Sulemānnagar;Sāhibābād Daulotpur;Mukandpur;Bhālswa Jahangirpur;Murādābād Pahāri;Deoli@28.50~eiejfifj;Tighri~fhfi;Saiyad-ul-ajaib;Sādatpur Gujran~jhjikhki;Jharoda Mazra Burāri~ji;Karāwalnagar~hijfjg;Mustafābād~hjih;Jīwanpur~ijjl;Gokalpur~ihii;Mandoli~glhlihiiijikjjjkjljmkkkl;Bābarpur;Jāfarābād@28.68;Chilla Soroda Bāngar~fhgi;Dalūpura~fgghglgmhihjhkhlik;Ali~ijikiljijjjk;Molārband~egfhgjgkglgmgniiijjh;Jaitpur~fjfkflfmgjgkglgmhjhkhlhmiiijikilimjhjijjjkjljm;Kondli~emfjfkflfmgigjgkglhjhkhlik;Gharroli~elfjfkflghgigjgkhihjhkijjj;Mīthepur~ffgfgghihjhkhlhmijikilimjijjjkjljm;Tikri Kalān~igjgkglg;Nangli Sakrawat;Rohini;Sultan Pur;Neb Sarai;Kusum Pur;Bhati~cfcgchcicjdedfdgdhdidjefegeheiejfffgfhfifjgfggghgigjhjijjijj;Mir Pur Turk;Raja Pur Khurd;Dayal Pur~ijjh;Shafi Pur Ranhola;Aya Nagar~dgefegfefffggegfhehfif;Gharonda Neemka Bangar;Kamal Pur Majra Burari~ijjjkj;Nithari;Taj Pul~fffgfhgfgggi;Ziauddin Pur~ii;Pul Pehlad~fgfhggghgi;Khajoori Khas;Sultan Pur Majra
Delta|CA|North Delta~gegihehfhiig;Tsawwassen~hm;Ladner
Derby|GB|Sinfin
Dhaka|BD|Ramna Maidan;Mātuail;Kafrul~fegdgehe;Dukuria;Bhatara~limj;Dhanmondi~idifjejf;Pallabi~geheiejf;Azimpur;Demra~gl;Paltan;Mirpur Model Thana~feffgegfhfifjf;Gulshan;Motijheel
Dhanbad|IN|Pāthardih~bfbgbhbicdcecfcgchcicjckdcdddedfdgdhdidjdkdlecedeeefegeheiejekelfbfcfdfefffgfhfifjfkgbgcgdgegfggghhchdhehf;Kātrās~cfcg;Jāmadoba~cedddedfecedeeefegfcfdfefffggdgf
Dharmapuri|IN|Lakkanahalli
Diourbel|SN|Tiébo
Dnipro|UA|Ihren~li;Nyzhnodniprovsk
Doha|QA|Al ‘Unayzah;Nu‘ayjah~cecfdedfedeeegfd;Madīnat Khalīfah~gghfhgie;As Sulţah al Jadīdah~dfeeeffege;Al Manşūrah;An Najmah;Al Hilāl al Gharbīyah~edeefd;Al Hilāl ash Sharqīyah;Al Ghānim;As Sadd~dfef;Umm Lakhbā~gfgghdhehfiejfjgkg;Farīj Kulayb~hf;Al Maţār al ‘Atīq;Ath Thumāmah Sab‘ah wa Arba‘ūn~figi;Ath Thumāmah Sittah wa Arba‘ūn~cecfcgdedfdgdheeefegehfdfefgfhgd;Ath Thumāmah Khamsūn~cecfdddedfdgedeeefegfdfefffgfhgcgdgfggghgihi
Domodedovo|RU|Vostryakovo@55.40
Donetsk|UA|Voznesenskyi~cfcgchcicj;Trudivskyi~biecfcfdgcgdhchdicidjcjdkdld;Bohodukhivskyi;Yuzivskyi;Kalynivskyi~hjij;Kyivskyi@48.05;Rutchenkivskyi;Bosse;Oleksandrivskyi;Chumakivskyi~emfmgmim;Tekstylnyk~bh;Smolyanskyi;Hladkivka;Azotne
Donskoy|RU|Severo-Zadonsk~gfgkhfhghihlieifigihiiijikiljejfjgjhjijjjkjljmkdkekfkgkhkikjkkklkmldlelflglhliljlkllmemfmgmhmimjmk
Dortmund|DE|Wickede~gigjhjiiijjhji;Scharnhorst~ijjgjhji;Lütgendortmund~ghjh;Huckarde;Hörde;Eving~jfjgji;Dorstfeld;Brackel;Aplerbeck~ghgigjhj
Dresden|DE|Loschwitz;Löbtau;Leuben;Klotzsche~ifigjfjgjhkfkglflglhlimgmh;Gorbitz~gegficidje;Blasewitz;Äußere Neustadt
Dubai|AE|Warīsān;Umm Suqaym;Ar Rāshidīyah;Jumayrā;Dayrah;Abū Hayl~khlgmg;As Saţwah;Al Waheda~ijkhlglhmgmh;Al Karama;Al Wasl;The Palm Jumeirah;Bur Dubai;Mirdif;Hawr al ‘Anz~mg;Mankhūl;Nāyf;Al Murar al Qadīm~mh;Al Warqaa;International City;Dubai Marina;Dubai Internet City;Al Safa;Dubai Festival City;Dubai International Financial Centre;Dubai Investments Park;Jebel Ali;Al Bada'a;Al Muteena;Al Mizhar First~hmhnijikilimjhjijjjkjljmkjkkklkm;Dubai Silicon Oasis;Al Furjan;Business Bay;Al Qusais 1~jh
Dublin|IE|Finglas~hgigjgjjkgki;Templeogue~eifi;Donaghmede~ifigihii;South Dublin~ejfj
Duisburg|DE|Rheinhausen~dhdigeif;Meiderich~kj;Hochfeld~ekfk
Dunkirk|FR|Saint-Pol-sur-Mer~gggiif
Durban|ZA|Ntuzuma;Folweni~bgbhcecfcgchcidddedf
Duyun|CN|Xiaoweizhai
Düsseldorf|DE|Wersten~efegeheifffigf;Düsseldorf-Pempelfort
East Honolulu|US|Hawai‘i Kai
East Jerusalem|PS|Shu‘fāţ~gj;Bayt Ḩanīnā;Old City~jj
Echizen|JP|Takefu~jg
Edmonton|CA|Wîhkwêntôwin
Eindhoven|NL|Tongelre~hihjihjh
El Pueblito|MX|Venceremos~gihhhihjigihiiijikjf;San José de los Olvera~ihjgkfkglelfme
El Salto|MX|Las Pintas de Arriba~ehfgfhgfgghehfhgieifigihiiijjdjejfjgjhjikfkg;San José del Quince~cfcgdfdgdhefegehfffgfhfigfggghhfhgjijjjk
Elazığ|TR|Sursuru
Elk Grove|US|Laguna~ihjejfjgjhkd
Erfurt|DE|Krämpfervorstadt
Erode|IN|Brāhmana Periya Agrahāram;Vīrappanchathiram;Kāsipālaiyam~cfeffm;Sūrampatti
Espoo|FI|Matinkylä~ckdjdkej;Leppävaara;Olari;Espoonlahti~bfbgbhcfcgchdfdgeeefegfeffgeheid
Exeter|GB|Heavitree
Fes|MA|New Fes;Fès al Bali
Feteşti|RO|Fetești-Gară
Fier|AL|Fier-Çifçi
Florence|IT|Campo di Marte~lh
Florianópolis|BR|Ribeirão da Ilha;Trindade@-27.59~le
Foshan|CN|Shiwan@23.00;Daliang~glhkhlhmijikiljjjkkikj;Nanhai~hn
Frankfurt am Main|DE|Gallus;Niederrad~fh
Fredericton|CA|Fredericton Northside
Freetown|SL|Goderich
Frisco|US|The Trails of Frisco~hgigjgkglh
Fuefuki|JP|Isawa~dfgfigjgjikgkhkilglhmgmh
Fujimino|JP|Ōi~fgfhgegfggghheifij;Kamifukuoka~ffgehehfhj
Fukuyama|JP|Shin’ichi~dfecedeeeffegfhg;Kannabechō-yahiro~eigjhihjihiijgjhkg
Fuling|CN|Lizhi
Funchal|PT|São Martinho;Santo António~ifjejf
Furano|JP|Shimo-furano
Fylí|GR|Áno Liósia~iijikikjljmj
Gateshead|GB|Felling
Gatineau|CA|Templeton-Est~eh;Aylmer~efegehfefffgfhfigdgegfgigjhchdhjicjc;Hull~fffgggghhi
Gdańsk|PL|Wrzeszcz;Osowa~ddhihjigihiijfjgjhjikekfkgkhlg;Chełm@54.34;Piecki-Migowo;Przymorze Wielkie~ihkjkkklljlkll;Środmieście;Ujeścisko-Łostowice;Wrzeszcz Dolny;Wrzeszcz Górny;Orunia Górna-Gdańsk Południe
Geelong|AU|Corio~ji;Highton
Gelsenkirchen|DE|Buer~gggkkh
Gent|BE|Wondelgem~ifigjf;Sint-Amandsberg;Mariakerke~fdgdhdigih;Gentbrugge~figgghgihihj
George Town|MY|Relau~ghhghhhi;Kampung Sungai Glugur;Jelutong;Ayer Itam;Glugor;Paya Terubong
Gera|DE|Lusan~bfbgbhbicecfcgcicjckdddlem
Getxo|ES|Algorta~hfhj
Gijón|ES|Natahoyo
Gold Coast|AU|Upper Coomera;Surfers Paradise;Southport;Palm Beach~cfcgdgdhehei;Nerang;Helensvale;Labrador;Pacific Pines;Robina
Gosen|JP|Muramatsu~cfcgdedfeeefff
Gothenburg|SE|Västra Frölunda~bgbhcjdkekfjgjhi;Björlanda~jcjdjejfjgjhkdkekfkgkhkildlelflglhliljmemfmgmhng;Majorna
Gotō|JP|Fukuechō
Gqeberha|ZA|New Brighton
Granadilla de Abona|ES|San Isidro@28.08~edeefe
Graz|AT|Wetzelsdorf;Straßgang;Sankt Peter@47.05;Eggenberg;Jakomini;Lend;Geidorf;Sankt Leonhard;Andritz;Gries
Groningen|NL|Korrewegwijk
Guadalupe|CR|Calle Blancos~fggg
Guangzhou|CN|Dasha~bicgchcicjckdddedfdgdhdidjdkeeefegeheiejekemfffhfifnhnin
Guarulhos|BR|Jardim Presidente Dutra~gjhjhkmemfng;Vila Galvão~kekflglh
Gujranwala|PK|Ladhewala Waraich
Guye|CN|Tangjiazhuang~ecelemfdfjfmkhkililjmimj
Guédiawaye|SN|N’diareme limamoulaye
Gwalior|IN|Morār
Haikou|CN|Xiuying;Qiongshan
Haiphong|VN|Kiến An@20.81;Đố Sơn
Hakusan|JP|Tsurugi-asahimachi~dleeefekelemfefjfkflfmgjgkglgmhihjhkhlhmhniiijikilimjijjjkjljmkjkkklkm
Halifax|CA|Armdale;Cole Harbour~gg;Downtown Halifax~iiij;Halifax South End;Halifax West End~jh;Clayton Park West~jg
Halle (Saale)|DE|Halle-Neustadt
Halton Hills|CA|Georgetown~emglikjkkkljmj
Hamamatsu|JP|Hamakita~fjfkgkhkhlikiljkkk
Hamburg|DE|Winterhude;Wilhelmsburg~djeiejfi;Volksdorf~eiejekelfifjfkflghgigjhhhiigihjglfmf;Stellingen;Steilshoop;Langenhorn~gfgghfhgihiikk;Schnelsen~ifigiijfjgjhji;Sasel~ijjjlhlimhmi;Rotherbaum;Rissen~efegehfffgfhhgigiijfjgjhkf;Rahlstedt~fhfigjgkhihjhkhlhmijik;Poppenbüttel~jgliljmimj;Ottensen;Othmarschen;Osdorf~ifig;Niendorf~jh;Neugraben-Fischbek~dedfefegeheifffgfhfifjggghgigjhg;Lurup~hfif;Hummelsbüttel;Horn;Hausbruch~dgdheheifhfi;Harvestehude;Harburg~ekfifjfkgigjgkhj;Hamm@53.55;Wandsbek;Marienthal;Hamburg-Mitte;Eimsbüttel;Altona;Eppendorf;Eißendorf~eefefffhfjfkgf;Eilbek;Billstedt~giiiij;Bahrenfeld;Alsterdorf;St. Pauli;Eidelstedt;Bergedorf~gjhjhkihijikiljg;Barmbek-Nord;Barmbek-Süd;Farmsen-Berne;Hamburg-Nord;Altona-Altstadt;Altona-Nord;Dulsberg;Hoheluft-Ost
Hamhŭng|KP|Hŭngnam
Hamilton|CA|Stoney Creek;Waterdown~gigjhihjijjijjkhkikjkklglhliljlkmfmgmhmimjmk;Ancaster
Hamilton|GB|Meikle Earnock
Hamilton|NZ|Hamilton East
Hannover|DE|Misburg~ejfjgjhjijikjhjijj;Linden-Nord~fggfhfif;Linden~gghfif;Bothfeld~igijjh;Bemerode~ejfjgjhkik;Südstadt;Nordstadt~gfhfif;Misburg-Nord~fjgjhjijikjhjijj
Hanoi|VN|Yên Phụ;Vĩnh Tuy;Trung Phụng;Long Bien;Thượng Cát;Thanh Liệt;Tây Tựu;Tây Hồ;Phú Đô;Nghĩa Đô;Mai Dịch;Liễu Giai;Hoang Cau;Hà Đông;Dịch Vọng;Dại Mỗ;Cổ Lóa~ikjkkklkmk;Bạch Mai;Ba Dinh;Cầu Diễn;Trâu Quỳ~gl;Cầu Giấy;Thanh Xuân;Đống Đa;Hoàn Kiếm;Hai Bà Trưng;Tây Mỗ;Gia Lâm~flgk;Cửa Nam;Ô Chợ Dừa;Láng Thượng;Bắc Từ Liêm;Vinhomes Ocean Park~ejekfifjfkgigjgkglhjhkhlikil;Vinhomes Smart City;Vinhomes Times City;Vinhomes Royal City;Yên Hòa;Linh Đàm;Bồ Đề;Yên Nghĩa;Dương Nội;Định Công;Đông Ngạc;Giảng Võ;Hoàng Liệt;Khương Đình;Kiến Hưng;Lĩnh Nam~fi;Phúc Lợi;Phú Thương;Tương Mai
Harare|ZW|Mount Hampden
Harbin|CN|Hulan
Havana|CU|Víbora Park;Vedado del Cotorro~bfbgbhchdiejfjfkgkglhlhm;Vedado;Santiago de las Vegas~fjfkflfmgdgjgkglgmhd;San Miguel del Padrón;Regla;Naranjito;Marianao;Mantilla;Víbora;Guanabacoa;Fontanar~ee;Cojímar;Cerro;Balcón de la Lisa~fegdgehdheib;Arroyo Naranjo;Almendares;Alamar;Ciudad Camilo Cienfuegos;Centro Habana;La Habana Vieja;Boyeros~eefe;Diez de Octubre;Plaza de la Revolución
Havant|GB|South Hayling~flgjgkglhfhjhkhlifiiij
Hechuan|CN|Yangcheng;Diaoyucheng;Nanjin
Heerlen|NL|Hoensbroek~ifiijgjhkh
Helsinki|FI|Vuosaari~flfmfngkglgmgnhkhlhmhnikiliminjljmjnkkklkmll;Taka-Töölö;Pitäjänmäki~hfieif;Oulunkylä;Munkkiniemi;Mellunkylä~ihiiimjhjijljmjnkikjkmljlk;Lauttasaari;Kallio;Kaarela~hfihjhjijjkhkilhlimi;Herttoniemi;Haaga;Laajasalo;Viikki;Suutarila~hfhghiieifigihjejfjgjhkekfkgkh;Suurmetsä~hihjihiiijikjijjjkjlkjkk;Vartiokylä~jikl;East Helsinki
Hida|JP|Furukawa@36.23~cecfdgeifjfkglgm
Higashimatsushima|JP|Yamoto~fjgjijjjjkkfkgkikjkklhliljlkmimj
Higashimurayama|JP|Akitsu~hiigihiijiki
Himeji|JP|Shirahamachō-usazakiminami~eifiijkk
Himi|JP|Himimachi~ejfkglhm
Hioki|JP|Ijūin~bjcjdjekfkhbhl
Hiroshima|JP|Gion
Hitachi-Naka|JP|Katsuta~egehfgfhfihfjf
Ho Chi Minh City|VN|Thủ Đức~im;Tân Bình;Gò Vấp;Chợ Lớn;Bình Thạnh;Quận Bốn;Quận Sáu;Quận Năm;Quận Mười Một;Quận Mười;Quận Ba
Hokuto|JP|Kamiiso~dhfiikjj
Hollywood|US|West Hollywood@26.02~jh
Homer Glen|US|Goodings Grove~hi
Hong Kong|HK|Tsuen Wan;Yuen Long San Hui;Yuen Long Kau Hui;Yuen Long;Yeung Uk Tsuen;Yau Tong;Yau Ma Tei;Wong Tai Sin;Wo Che;Wang Tau Hom;Wan Chai;Wah Fu;Tuen Mun San Hui;Tuen Mun;Tsz Wan Shan;Tsing Yi Town;Tsim Sha Tsui;Tseung Kwan O;To Kwa Wan;Tiu Keng Leng;Tin Wan;Tin Shui Wai;Ting Kau;Tai Wo Hau;Tai Wai;Tai Shui Hang;Tai Po;Tai Mei Tuk;Tai Kok Tsui;Siu Lek Yuen;Shuen Wan;Sheung Shui;Shek O;Shek Lei;Shek Kip Mei;Sha Tin Wai;Sha Tin;Sham Tseng;Sham Shui Po;Sau Mau Ping;San Tin@22.37;San Tin@22.50;San Po Kong;Sai Wan Ho;Sai Kung;Pok Fu Lam;Ping Shan;San Tung Chung Hang;Mount Davis;Mong Kok;Mid Levels;Ma Tau Wai;Ma On Shan;Leighton Hill;Lam Tin;Kwun Tong;Kwai Chung;Kowloon Tong;Kowloon City;Kowloon;Kennedy Town;Kam Tin;Hong Lok Yuen;Ho Man Tin;Aberdeen;Ha Tsuen;Hang Hau;Fo Tan;Fanling;Discovery Bay;Chuk Yuen;Cheung Chau;Chek Chue;Victoria;Fortress Hill;Jordan;Wong Chuk Hang;Tai Koo;Tung Chung;Sung Wong Toi;So Uk;City One;Mei Foo;Kadoorie;Kai Tak;The Peak;Lei Tung;Pok Hong;Shui Chuen O;Prince Edward;Discovery Park;Nam Cheong;Olympic;Whampoa;Laguna City;Choi Wan;Sun Tin Wai;Pat Heung;Butterfly;Fairview Park;Shap Pat Heung;South Horizons;LOHAS Park;Braemar Hill;Hok Yuen;Laguna Verde;Wu Kai Sha;Lee On;Kam Ying;Sam Shing;Aldrich Bay;City Garden;Keng Hau;Un Chau Estate;Pak Tin Estate;Shek Kip Mei Estate;Mei Foo Sun Chuen;Hoi Lai Estate;Fu Cheong Estate;So Uk Estate;Siu Sai Wan Estate;Taikoo Shing;Heng Fa Chuen;Yiu Tung Estate;Lei Tung Estate;South Horizons (Estate);Whampoa Garden;Oi Man Estate;Tak Long Estate;Chuk Yuen North Estate;Tung Tau Estate;Choi Hung Estate;Choi Wan Estate (I & II);Lower Wong Tai Sin Estate (I & II);Tsz Ching Estate;Wang Tau Hom Estate;New Territories;Hong Kong Island;Kowloon City Centre;Kowloon West End
Honiara|SB|Nggosi;Kola'a;Vura~gjhj
Honjō|JP|Kodamachō-kodamaminami~ehfcfdfigcgdgehdhlieif
Honolulu|US|Kaimukī;Kalihi-Palama;Diamond Head / Kapahulu / Saint Louis Heights;Mō‘ili‘ili;Waikīkī;Manoa;Makiki / Lower Punchbowl / Tantalus;Kalihi Valley;Ala Moana - Kakaʻako;McCully - Moiliili;Nuuanu - Punchbowl;Liliha - Kapalama;Aliamanu / Salt Lakes / Foster Village;Airport
Horlivka|UA|Tsentralno-Miskyi@48.30;Kindrativskyi;Mykytivskyi~ke
Hosūr|IN|Mattigiri~dddedidjdkedeefdfeffgeheieje;Jūjūvādi~ffgegfgghfhgjhkgkhlglhmgmhmingnhni;Mūkondapalli~fegehehf;Avalēpalli~lemf
Houston|US|Alief~effffggfhf
Huddinge|SE|Trångsund~fifjfkflhiigihiiijikjgjhjijj
Huludao|CN|Lianshan
Hulunbuir|CN|Hailar
Hvidovre|DK|Avedøre~hgig
Hyderabad|IN|Uppal Kalan~hi;Patancheru~cfdedfdgeeefegfefffgfhgdgegfgghdhehfhjicidieifigijjcjdjejfjgjhjijjkdkekfkgkhkikjldlelflglhliljmemfmgmhmimjnhni;Kukatpally~jg;Gaddi Annaram;Lal Bahadur Nagar~fkflfmgkglgmhjhkii;Malkajgiri~ifjgkh;Quthbullapur~hjjikhlg;Serilingampalle~ddedfdfefffggdgegfgghehf;Rāmachandrapuran~cedeeeefegfdfefffgfhgdgegfggjhkh;Rāniganj~jh
Hyesan|KP|Hyesan-dong
Ichikikushikino|JP|Kushikino~cjldlf
Ichinomiya|JP|Kuroda~gfhehfihiiij
Iga|JP|Ueno-ebisumachi~eced
Inashiki|JP|Edosaki~dkhdjdke
Inazawa|JP|Sobue~fgfhgfgghehfidieifjejfjgkhki
Independence|US|East Independence~dh
Indianapolis|US|Broad Ripple
Ingelheim am Rhein|DE|Nieder-Ingelheim~jh
Ingenio|ES|Carrizal~bgcgdgegeheifgfhggjhji
Innsbruck|AT|Wilten;Pradl;Hötting
Ipoh|MY|Lahat~fefffgfhfigdjcjdkc;Bercham;Kampung Manjoi~ibjckckdkeldlelfme
Iquitos|PE|Belen
Irinjālakuda|IN|Porathissery~jgkhki
Irvine|US|Woodbridge@33.68;Westpark~iejh;UC Irvine~dgdhegeheifgfhgghgig;El Camino Real~igjh;Stonegate~gkhlhmki;Northwood~igkj
Isa|JP|Ōkuchi-shinohara~injmkllk
Isesaki|JP|Sakai-nakajima~egfgfhfigfgjgkhihjijjj
Isfahan|IR|Rehnān~gghgig
Ishioka|JP|Suginami~ckdjdkemfmglhkhlikjjki
Iskandar Puteri|MY|Skudai~gjhj;Taman Universiti~jejfkdkekfkg;Bukit Indah~jj;Perling~fjgihjiiijjhji;Horizon Hills
Istanbul|TR|Zeytinburnu;Zekeriya;Yakuplu;Üsküdar;Ümraniye;Tarabya;Şişli;Maltepe;Küçükçekmece;İstinye;Gürpınar~ji;Fatih;Esenyurt~ifjfkflf;Esenler;Eminönü;Beykoz;Bağcılar;Arnavutköy;Merter Keresteciler;Güngören Merter;Ataşehir@40.98;Başakşehir;Beylikdüzü;Bahçelievler;Sultangazi;Sultanbeyli;Sancaktepe;Çubuklu
Isumi|JP|Ōhara~gcgd
Itoshima|JP|Maebaru-chūō~fmgmhmimjmklll
Ivano-Frankivsk|UA|Pasichna;Knyahynyn
Izumo|JP|Hiratachō~fmfngmgnhnimjmkm
Izu|JP|Shuzenji~jcjdjfjgjhjikekf
Iğdır|TR|Bağlar Mahallesi
Jammu|IN|Jammu Cantonment~hm
Jamnagar|IN|Bedi
Jeju City|KR|Tallang-dong;Ara-dong;Seodong;Ido-dong;Ora-dong
Jelcz Laskowice|PL|Jelcz
Jena|DE|Lobeda
Jerusalem|IL|Giv\`at H̱ananya;Qiryat HaYovel~hfig;West Jerusalem
Jiangjin|CN|Degan
Jiawang|CN|Jiawang Zhen~llmi
Jinzhong|CN|Yuci
Johannesburg|ZA|Sandton;Alexandra;Diepsloot~igiiijikjbjcjdjejfjgjhjijjjkjlkckdkekfkgkhkikjkkklldlelflglhliljlkmemfmgmhmimjmknfngnhni;Ivory Park~dhdidjdkeheiejfgfhfifjghgihijgjhkgkhki
Johor Bahru|MY|Kampung Larkin Lama;Kempas~hghhigihiijgjhji;Kampung Kangkar Teberau;Johor Jaya;Taman Permas Jaya;Setia Tropika~igjfjg;Taman Scientex~ll;Bandar Seri Alam
Jurupa Valley|US|Glen Avon~diiiijjejhjikf;Rubidoux~eefffgfkghgigjgkglhihjhkiiijikjfjgjhjijj
Kaizhou|CN|Fengle;Zhendong
Kai|JP|Ryūō~ggghhfhj
Kajang|MY|Kampong Baharu Cheras Batu Sebelas~kh;Kampung Baru Balakong~egfffggf;Bandar Mahkota Cheras~jf;Bandar Tun Hussein Onn~jh
Kamisu|JP|Hasaki~cfdedfeeefegfefffggegfggghgnhdhehfhghjhkhlhmhnidieifijikiliminjdjkjljmkkklkmll
Kamloops|CA|Brocklehurst
Kamyanske|UA|Livyi Bereh@48.59~ld
Kanifing|GM|Latri Kunda;Ibo Town;Bakau New Town
Kannur|IN|Pallikunnu~hg;Chelora~gihiigih
Kanpur|IN|Jājmau~fmgmhlhmhnikiliminjkjljmkjkklilj;Kanpur Cantonment~iljkjlkjli
Kaohsiung|TW|Fengshan
Karachi|PK|Malir Cantonment;Pakistan Employees Cooperative Housing Society;Karachi University Employees Co-operative Housing Society
Kars|TR|Yenişehir@40.58;Şehitler
Kasama|JP|Tomobe~dgedgjgkhkikjkkk
Kashihara|JP|Kashiwara@34.45~effgfhfigghghhigjgjh
Katagami|JP|Tennō~bfgeheidiejdjekdkeldlememf
Katori|JP|Sawara~ceddfc
Katō|JP|Yashiro~eifgfhgegfheifjf
Kaunas|LT|Aleksotas;Dainava (Kaunas);Šilainiai;Eiguliai
Kawaguchi|JP|Hatogaya-honchō~iijfkg
Kawasaki|JP|Noborito~hiigih
Kazo|JP|Kisai~fgheie
Kağızman|TR|Şahindere
Kelowna|CA|Okanagan Mission~gehf;Rutland
Kent|US|East Hill-Meridian~gjigiiijikjg
Kerch|UA|Arshyntseve
Kharkiv|UA|Saltivka;Zhuravlivka;Pivnichna Saltivka;Oleksiyivka~ieifjgjhkhkili;Kharkiv Tractor Plant Microdistrict;Nova Bavariya~dfeeefegfffgig;Kholodna Hora~hd;Novi Budynky
Khimki|RU|Skhodnya
Khmelnytskyi|UA|Rakove
Khobar|SA|Thuqbah
Kiel|DE|Elmschenhagen~figj
Kifisiá|GR|Néa Erythraía~jfkekflelfmemf
Kikugawa|JP|Maruobara
Kingston|JM|New Kingston;Half Way Tree
Kinshasa|CD|Masina
Kirishima|JP|Kokubu-matsuki;Hamanoichi~cfcgchdedfdgeeefeg
Kirkland|US|Inglewood-Finn Hill~fdgehfifigii
Kita-Akita|JP|Takanosu~ilkklkmj
Kitchener|CA|Forest Heights~jfjg;Vanier@43.43~ejfkgkhk
Klagenfurt am Wörthersee|AT|Sankt Peter@46.63;Sankt Martin
Klang|MY|Bandar Bukit Raja~gk;Pandamaran
Kochi|IN|Kakkanad~fhgghhhihjifiiijjgjhji;Kanayannur~if
Komatsu|JP|Nomimachi~lhmf
Konstanz|DE|Petershausen-West
Korolev|RU|Yubileyny~ifjf
Kosai|JP|Arai@34.68~dldmelemflglhliljlklll
Kotka|FI|Karhula~gmiljkjlkklkmknj
Kouvola|FI|Anjala~cgdgdhdidjdkefegeheiejekelfffgfjfkflfmggglgm
Kozhikode|IN|Beypore~figihi;Cheruvannur~fighhihj
Kraków|PL|Bieńczyce;Grzegórzki
Kramatorsk|UA|Sotsmisto;Sonyachnyi~ck
Krasnodar|RU|Pashkovskiy
Krefeld|DE|Uerdingen~eifjfkflgkglhkijjikgkh;Fischeln~fighgigjhjhk;Bockum~ejfkflglkh
Kremenchuk|UA|Kryukiv~biciec;Molodizhne;Rakivka~bhbich
Kropyvnytskyi|UA|Fortechnyi;Podilskyi
Kryvyy Rih|UA|Terny~kdkekfkgkhkikjkklelflglhliljlkllmfmgmhmimjmk;Damanskyi~kekfkgkhkildlelflglhliljlkmemfmgmhmimj
Kuala Lumpur|MY|Setapak~igjhjikililjmj;Seputeh;Sentul;Kepong~gghfhgifigihjfjg;Cheras~hjii;Sri Petaling~fh;Bukit Bintang;Taman Petaling~hg;Taman Melati~hgigihiiijjgjhjijjjkkgkhkikjkkkllglhliljlkmhmimj;Desa Parkcity~ggih;Mont Kiara;Taman OUG~hf;Taman Tun Dr Ismail~ggghhgig;Bangsar~gf;Wangsa Maju~fihihjiiijikjijjjkjlkikjkkklkmljlkllmjmk;Kuchai Lama;Taman Sri Sinar;Alam Damai~ggghhhihii;Desa Petaling;Bukit Kerinchi~fggghg;Titiwangsa;Bukit Jalil~eheifgfhfiggghgihghi;Taman Desa
Kuki|JP|Shōbu~fiihii;Kurihashi~gihfieifigiiijikjejfjgjhjikekf;Washinomiya~gfgjhgigihjgjhkg
Kulai|MY|Bandar Putra Kulai~gmimjm
Kumagaya|JP|Menuma~hehjieihiijejg
Kumamoto|JP|Uekimachi-mōno~fdgdhjijjfjgjkkfkgkh;Kotō~gj
Kumasi|GH|Tafo;New Tafo
Kunming|CN|Majie@25.03~bfcecfde
Kurume|JP|Tanushimarumachi-toyoki~bgbhbicgchcicjckdfdgdhdidjdkegeheiejfjgjifigihiijh
Kuwait City|KW|Ad Dasmah~gi
Kyiv|UA|Vyhurivshchyna-Troyeshchyna~kglg;Telychka;Stara Darnytsya;Podil@50.47;Nova Darnytsya;Bortnychi~dlelflglgmhmimjm;Bilychi~fffg;Obolon~kikj;Demiyivka;Borshchahivka~hfhg;Darnytsya Car Repair Plant Microdistrict~gmhlik;Holosiyiv;Pechersk;Svyatoshyn~fffgfh;Dniprovskyi;Desna~kkljlk;Solomyanka;Shevchenkivskyi@50.46;Nyvky;Pozniaky;Darnytsya~fmgmhmilimjk;Bereznyaky;Voskresenka;Stare Misto;Vynohradar;Teremky-I~cfdfeffeffgegfhfif;Teremky-II~dgefegfffggghg;Teremky~dfeffeffgegfhfif;Vidradnyi;Oleksandrivska Slobidka;Chokolivka;Darnytskyi Masyv;Livoberezhnyi Masyv;Lisovyi Masyv;Rayduzhnyi Masyv;Vyshhorodskyi Masyv;Priorka;Mostytskyi Masyv;Syrets;Kurenivka;Tatarka;Shulyavka;Lukyanivka;Mykilska Borshchahivka~ghhehfieif;Kharkivskyi Masyv;Pivnichni Osokorky;Klov;Kybalchych;Pivnichno-Brovarskyi Masyv;Rusanivka;Saperna Slobidka;Minskyi Masyv;Nyzhnya Telychka;Vitryani Hory;Karavayevi Dachi;Pivdenna Borshchahivka~fh;Novobilychi~fffg;Nova Zabudova
Kyoto|JP|Arashiyama~hfif;Kamigyō-ku~ikjlklll
Kyōtanabe|JP|Tanabe@34.82~fkhfhjihii
Köln|DE|Porz am Rhein~fj;Nippes;Humboldtkolonie;Deutz;Altstadt Sud;Altstadt Nord;Neuehrenfeld;Bilderstöckchen;Neustadt/Nord;Neustadt/Süd~gf;Kalk;Rodenkirchen;Mülheim@50.97
Kōka|JP|Minakuchichō-matoba~bfbgbhgeki
Kōnosu|JP|Fukiage-fujimi~fffggfhfhghiigihij
Kōshū|JP|Enzan~cjckhgieifigjdjejfkdkekfldle
La Calera|CL|Hacienda La Calera~fcfdfhgdge
Lagos|NG|Surulere;Shomolu;Mushin;Makoko;Aliayabiagba;Obalende;Ajegunle;Alimosho~hdlhli;Lekki
Lahore|PK|Model Town
Lake Stevens|US|West Lake Stevens~gfhfjg
Lamezia Terme|IT|Sambiase;Nicastro
Langley|CA|Walnut Grove~heieifil;Willoughby~jfkfkg
Las Palmas de Gran Canaria|ES|Centro
Lasarte|ES|Oria~dkelfkiiji
Laval|CA|Chomedey~egehfgfhfigi;Duvernay;Laval-des-Rapides~gi;Saint-Vincent-de-Paul~ii;Val-des-Arbres
Leeds|GB|Chapel Allerton
Leicester|GB|Humberstone;Evington~fjgi
Leiden|NL|Merenwijk~giig
Leipzig|DE|Gohlis~kglg
Leuven|BE|Kessel-Lo;Heverlee~ig;Blauwput
Leverkusen|DE|Opladen~if
León de los Aldama|MX|Medina;Centro Familiar la Soledad~eefdkc;La Ermita~jb
Lhasa|CN|Chéngguān Qū~bgbhcgchdgdheeefegehfffgfhgghgigih
Lima|PE|Santiago de Surco;San Isidro;Miraflores;Barranco;Santa Anita - Los Ficus;San Francisco De Borja;Jesus Maria;Breña
Linping|CN|Xingqiao~chcidgeeeffdfeff;Tianducheng~cicjckdhdidjegehfffggdgegfgg
Lisbon|PT|Sete Rios;Olivais~ig;Marvila~gk;Lumiar~ig;Carnide~hgif;Campo Grande;Benfica~hgig;Belém;Areeiro;Alcântara;Alvalade;São Jorge de Arroios;Parque das Nações~jm;Cidade Universitária;Campo De Ourique
Liverpool|GB|Speke~djeiejfhfifjghgigjhjij;Garston~fffifjgfgghf;Fazakerley~hjig;Old Swan~hi;Allerton;Kirkdale;Kensington;Belle Vale~gihjhk;Hunts Cross;Norris Green~ijik
Liège|BE|Grivegnée~ghgi
Logan City|AU|Rochedale South
London|GB|Worcester Park;Wood Green;Woodford Green;Wimbledon;Willesden;City of Westminster;West Ham;Wembley;Welling;Walthamstow;Wallington;Uxbridge;Upper Norwood;Totteridge;Tottenham;Sutton;Streatham;Stratford;Stepney;South Norwood;Southall;Shepherds Bush;Ruislip;Romford~limi;Roehampton;Richmond;Putney;Purley;Ponders End;Plumstead;Pinner;Palmers Green;Orpington~cgeiejfjfkflgk;Notting Hill;Northolt;Norbury;New Malden;New Cross;Morden;Mitcham;Limehouse;Islington;Isleworth;Ilford;Hounslow;Hook;Highbury;Heston;Hayes@51.52;Hayes@51.38;Harrow;Harlesden;Hanworth;Hampton;Greenwich;Greenford;Fulham;Friern Barnet;Finchley;Feltham;Enfield Lock;Enfield Town;Eltham;Edmonton;Dagenham;Croydon;Cricklewood;Coulsdon;Chiswick;Chislehurst;Chingford;Chessington;Chelsea;Catford;Carshalton;Brent;Bow;Blackwall;Bexley~gigj;Beckenham;Barnet;Barnes;Barking;Acton;Camden Town;Soho;Bayswater;Pimlico;Kilburn;Chalk Farm;Shadwell;Battersea;Tooting;South Croydon;Hornchurch~ik;Surbiton;Becontree;Brixton;Bethnal Green;Canary Wharf;Leytonstone;Hadley Wood;Muswell Hill;Blackheath;Abbey Wood;West Ealing;Golders Green;Earlsfield;Peckham;Holloway;Harringay;Canning Town;Manor Park;Thamesmead;Brockley;Stamford Hill;Archway;Ealing Common;South Ruislip;Wealdstone;East Barnet;Perry Vale;Furzedown;Queenstown;Valence;Seven Sisters;Tottenham Hale;Mayesbrook;Parsloes;Latchmere
Longueuil|CA|Greenfield Park~ggghgi;Laflèche~fgfi;Saint-Hubert~fggkhihj;Le Vieux-Longueuil~gghg
Los Angeles|US|Atwater Village~ii;Boyle Heights~fhhi;Brentwood@34.05~gggh;Canoga Park;Chatsworth~gehchdhehfidieifjdjejfjgkdkekfkgkhkikjldlelflglhlimd;Encino~fe;Hollywood@34.10~hg;Koreatown;North Hollywood~hiiiji;Northridge~lh;Pacific Palisades~bfcecfcgdddedfdgecedeeehfcfdfeffgbgcgdgegfgihbhchdheicidje;Reseda;San Pedro~cecfcgchcicjdedfdgdhdidjdkejekelfefkgegkhfifij;Sawtelle~gghf;North Hills;Sherman Oaks~fi;Studio City~fgfh;Sunland~egehieifigihijikiljejfjgjhjijjjkjljmkfkgkhkikjkkklkmlflglhliljlkllmfmgmhmimjmk;Sylmar~ghgkhchjhkidiiijikiljejfjgjhjijjjkjlkfkgkhkikjkkklljlk;Tujunga~fffgfhfigijijjjkkhkikjkkkllhliljlkllmimjmk;Universal City@34.14~ffihii;Van Nuys;Venice@33.99~dddeedeefcfdfegcgdheigijjh;Wilmington@33.78~figjhjigihiiijjijjjk;Winnetka;Woodland Hills~cgdhdieheifhfifjgh;West Hills~ffgegfhdhehfidieifjejfjgkekfkg;Silver Lake;Echo Park;Valley Glen;Vermont Square~hf;Mid-City~fh
Los Reyes Acaquilpan|MX|La Magdalena Atlicpac~hkiiijjg
Louisville|US|Fern Creek~ckdlih;Highview;Newburg;Okolona;Pleasure Ridge Park~jikg;Valley Station
Lower Hutt|NZ|Wainuiomata~lk
Luanda|AO|Maianga;Benfica;Cazenga;Golfe;Camama;Talatona;Kikolo~limgmhmingnh;Mulenvos;Kilamba;Ingombota;Nova Vida;Rangel;Samba;Sambizanga;Kima Kieza;Hoji ya Henda
Lubao|PH|Santa Cruz@14.91~ckek
Ludwigshafen am Rhein|DE|Gartenstadt
Luhansk|UA|Shevchenkivskyi@48.56;Verhunskyi;Vilkhivskyi;Kamyanobridskyi;Skhidni Kvartaly
Lushui|CN|Liuku
Luzern|CH|Littau~egfgfhggghih
Lviv|UA|Sykhiv~gkhj;Novyi Lviv
Lyon|FR|Lyon 02;Lyon 03~ii;Lyon 04~igjh;Lyon 05;Lyon 06~hiii;Lyon 07;Lyon 08~ghgihiii;Lyon 09~igjfjg;Lyon 01
Macau|MO|Nossa Senhora de Fátima;Santo António;São Lázaro;São Lourenço;Taipa;Lai Chi Van;Luhuan;Zhuojiacun;Sé
Madrid|ES|Villaverde~fgfhgf;Vicálvaro;Vallecas;Tetuán de las Victorias;Puente de Vallecas;Peña Grande;Valdebernardo;Moratalaz;Prosperidad;Alameda de Osuna~ik;Hortaleza;Fuencarral~ii;Entrevías;El Goloso~hiii;Campamento~figfggigihii;Ciudad Lineal;Chamartín;Canillejas;Canillas;Barajas de Madrid~gjhjijikjgjhjijjjkkikj;Aravaca~fhgghfhg;Pinar de Chamartín;Moncloa-Aravaca;Arganzuela;San Blas-Canillejas;Latina~if;Usera;Salamanca@40.43;Chamberí;Carabanchel;Madrid Centro;Retiro;Lavapiés;Cuatro Caminos;El Viso;Fuencarral-El Pardo;Villa de Vallecas~eigj;Almendrales;Justicia;Casco Histórico de Vallecas~dgdhdidjegeheiejfgfjhk;Castellana;Casco Histórico de Vicálvaro~figigj;Apostol Santiago;Niño Jesús;Lista;Embajadores;Valdezarza;Nueva España;Chopera;Ibiza@40.42;Puerta del Angel~hf;Recoletos;Gaztambide;Goya;Fuente del Berro;Arapiles;Imperial;Acacias;Palacio;Universidad;Legazpi;Delicias@40.40;Palos de Moguer;Pacífico;Adelfas;Estrella;Guindalera;Ciudad Jardín;Hispanoamérica;Berruguete;Castilla;Bellas Vistas;Castillejos;Almenara;Valdeacederas;Trafalgar;Almagro;Rios Rosas;Vallehermoso;Costillares;Argüelles;Pilar;Lucero~hgig;Vista Alegre~ffif;Comillas;Opañel;La Paz;Pueblo Nuevo;Concepción;Valverde~ii;Las Águilas~ggghjg;Puerta Bonita~gggh;Cármenes~hf;Aluche~ig;San Isidro@40.40;Mirasierra;Ciudad Universitaria;Numancia;Buenavista~fhgfgggh;Abrantes~gh;Orcasitas~fggg;Quintana;Marroquina;San Fermín;Moscardó;Pradolongo;Portazgo;San Diego;Palomeras Bajas;Palomeras Sureste;Media Legua;Fontarrón;Vinateros;Ventas;San Pascual;Piovera;Pinar del Rey;San Cristobal~eiejekfhfifjggghgigjhf;Los Rosales;Los Angeles~gf;Santa Eugenia;Valdefuentes~igihiiij;Butarque~eheiejfgfhfifjgfggghgi;Simancas;Arcos;Rosas~hi;Rejas~ghgihjijjj
Madurai|IN|Tirupparangunram;Paravai;Tiruppālai;Melmadai;Anuppānadi;Vandiyūr;Vilāngudi;Ānaiyūr;Nāyanakulam;Kannānendal;Avaniyāpuram
Mafikeng|ZA|Mmabatho
Magdeburg|DE|Neue Neustadt
Mahdia|TN|Zouila~ke
Maia|PT|Vermoim~jjkilflg
Mainz|DE|Gonsenheim~hfigjgjh
Makati City|PH|Bel Air~hfhiig
Makiyivka|UA|Khanzhonkove~figjhjhkhlikiliminjljmklkmlk;Tsentralno-Miskyi@48.06;Khanzhonkivskyi~fj;Hruzkyi;Hirnytskyi;Berestovskyi~gg
Malacca|MY|Klebang Besar;Kampung Tanjung Minyak;Kampung Kerubong~gigjhghiifigiijgjh;Kampung Bukit Baharu;Bukit Rambai;Kawasan Perindustrian Cheng
Malmö|SE|Limhamn
Mamoudzou|YT|Mtsapéré~ieifig
Manchester|GB|Old Trafford~hfigih;Longsight~gj;Manchester City Centre~hgigjg
Manila|PH|Santa Cruz@14.60~ijjijj;Quiapo~ijjijj;Port Area~efegeh;Paco~ji;Binondo~ji
Manouba|TN|Den Den~fffgfjghgihhih
Maple Ridge|CA|Haney~nf
Marikina City|PH|Calumpang~ghgihfhgig
Marilao|PH|Loma de Gato~ehfgfhfiigihiiji
Mariupol|UA|Pravyi Bereh;Livyi Bereh@47.11
Marseille|FR|Saint-Loup~hk;Sainte-Marguerite@43.26;Mazargues;Les Olives~hijhkh;La Pomme~gk;Marseille 01;Marseille 02;Marseille 03;Marseille 04;Marseille 05;Marseille 06;Marseille 07;Marseille 08;Marseille 10;Marseille 09;Marseille 11~gk;Marseille 12;Marseille 13;Marseille 14;Marseille 15~hfhgigihjhjijjki;Marseille 16~hdieigihjh;La Blancarde;Le Camas;Saint-Barthélémy
Massa|IT|Marina di Massa~gkjg
Matosinhos|PT|Leça da Palmeira~kimgmh
Matsuyama|JP|Hōjō~fngnhnikiliminjjjkjljmkjkkklkmliljlkllmjmk
Melbourne|AU|Yarraville;Wollert;Wheelers Hill;Werribee;Wantirna South;Truganina;Thornbury;Thomastown;Templestowe;Tarneit;Springvale;South Yarra;Seaford;Saint Kilda;Saint Albans;Rowville;Ringwood;Richmond;Reservoir;Preston;Port Melbourne;Point Cook;Pascoe Vale;Officer;North Melbourne;Northcote;Noble Park;Narre Warren;Mulgrave;Mount Waverley;Mount Martha;Mornington;South Morang;Mooroolbark;Moonee Ponds;Mitcham;Mill Park;Mernda;Lilydale;Lalor;Keysborough;Kew;Hawthorn South;Hawthorn;Hampton Park;Greenvale;Greensborough;Glen Waverley;Glenroy;Glen Iris;Glenferrie;Frankston East;Frankston;Footscray;Essendon;Epping@-37.65;Eltham;Doreen;Doncaster East;Doncaster;Deer Park;Dandenong;Croydon;Cranbourne;Craigieburn;Coburg;Clayton;Caulfield North;Carrum Downs;Carnegie;Carlton;Camberwell;Brunswick;Brighton;Boronia;Berwick;Bentleigh East;Bentleigh;Ascot Vale;Cheltenham;Caroline Springs;Hoppers Crossing;Ferntree Gully;Southbank;Docklands;Elwood;Burwood@-37.85;Balwyn North;Malvern East;Brighton East;St Albans;Endeavour Hills;Taylors Lakes;Roxburgh Park;Wyndham Vale;Hillside;Bundoora;Keilor East;Cranbourne East;Cranbourne North;Cranbourne West;Narre Warren South;Dandenong North;Frankston South;Sunshine West;Altona Meadows;Taylors Hill;City of Port Phillip;Melbourne City Centre
Memphis|US|Cordova~ejekfifjfkflgjgkglgmgnhfhghjhkhlhmhnifijikiliminjjjljmjnkhkikjkkklljlkllmk;New South Memphis
Menifee|US|Sun City@33.71~ifjgjh
Metairie|US|Metairie Terrace~fj
Metepec|MX|San Jerónimo Chicahualco~igihii;San Francisco Coaxusco~hfigihjh;San Salvador Tizatlalli
Mexico City|MX|Xochimilco;Álvaro Obregón;Gustavo Adolfo Madero~gkglhlhmijikilimjhjijjjkjlkhkikjlh;Tlalpan;Tláhuac~fj;Polanco~gegfhfig;Magdalena Contreras~eefeff;Iztapalapa;Iztacalco~hjij;Delegación Cuajimalpa de Morelos~hgigihiijfjgjhjijjkfkgkhkikjlelflglhmemf;Coyoacán;Azcapotzalco~hfifihii;San Lorenzo Acopilco~bicgcicjdfdgdjdkefekelfefffggegfgghehfhghhih;Benito Juarez;Venustiano Carranza@19.44~ikiljkjlklkm;Miguel Hidalgo~gegfhfig;Cuauhtémoc@19.45;Benito Juárez;Colonia del Valle;Colonia Lindavista~glgmhmhnifikiliminjijjjkjlkikj;Colonia Nativitas
Miami Gardens|US|Carol City~jfjg;Norland~gihiih
Miami|US|Allapattah;Coconut Grove~cidhdiegeheiejfffgfhfifjgfghgigjhfhgig;Flagami~gghijgjhkhki;Little Havana
Midori|JP|Ōmamachō-ōmama~hchihjiciiijikjcjjjkjlkckkkl
Milan|IT|Quarto Oggiaro~hfhh;Barona~gg;Città Studi~ii;Greco;Brera;Parco Lambro - Cimiano~gi;Gallaratese~ffgfigih;Giambellino~fh;Bande Nere;Padova~gi;Adriano~hhhiih;Umbria - Molise;Corsica;Selinunte;Stadera~gf;Tortona@45.45;Duomo;Magenta - S. Vittore;Lodi - Corvetto~hi;Washington;Navigli;Dergano;Buenos Aires - Venezia;Pagano;Sarpi;Centrale;Loreto;Isola;De Angeli - Monte Rosa;Forze Armate~gghf;Ticinese;Porta Romana;Chinatown
Millcreek|US|East Millcreek~fighigihjgjhkgkh
Mima|JP|Wakimachi~fkgkhkmfmg
Minami-Alps|JP|Minamiarupusu
Minamiawaji|JP|Fukura~fegdhchdibicjb
Minamichita|JP|Toyohama~jg
Minamisatsuma|JP|Kaseda-shirakame~djfkgkhkhlilimjmkmmkni
Minamiuonuma|JP|Shiozawa~fbgbgchbhchdicidje;Muikamachi
Minneapolis|US|Longfellow Community~ehejfifjgigjhjiiijji
Minsk|BY|Uschod~ijjj;Kamiennaja Horka~hcidje
Misato|JP|Kogota~gehfhjifijjgjjkgkhkjlhliljlkmhmi
Miskolc|HU|Diósgyőr
Mitaka|JP|Inokashira~fhig
Miyakojima|JP|Hirara
Miyama|JP|Setakamachi-takayanagi~eefeffgfhfhgigihiijg
Miyawaka|JP|Miyata~egfifj
Mobile|US|Tillmans Corner
Mombasa|KE|Jomvu~feigiiijjgjhjijjkgkhkikjkklglhliljlkmhmimj
Monaco|MC|Monte-Carlo
Montréal|CA|Ahuntsic-Cartierville~hh;Cartierville~hg;Notre-Dame-de-Grâce~fghi;Pierrefonds~dgefegfefffgfhgegfgihdhehjicidiejcjd;Saint-Laurent;Saint-Léonard;Saint-Michel;Verdun;L'Île-Bizard–Sainte-Geneviève~fegdgehchdheicidieifjcjdjejfji;Ville-Émard~fehf;Snowdon;Saint-Henri~gf;Mile End;Parc-Extension~hh;Outremont;Desmarchais-Crawford~fj;Ile-des-Soeurs~gihi;Le Plateau-Mont-Royal;Ville-Marie;Le Sud-Ouest~ih;Mercier–Hochelaga-Maisonneuve~hjijji;Montréal-Nord~ih;Pierrefonds-Roxboro~fhghgihiigihiiijjhjiki;Rivière-des-Prairies–Pointe-aux-Trembles~fkhfhgifigihiijhjijjkikj;Rosemont–La Petite-Patrie;Villeray–Saint-Michel–Parc-Extension
Moscow|RU|Zyuzino;Zyablikovo~fgfhfifjgj;Zhulebino~ghhiikji;Zamoskvorech’ye;Yasenevo;Vykhino-Zhulebino;Vostryakovo@55.67~hfhg;Altuf’yevskiy~iiji;Vorob’yovo;Nagornyy;Novovladykino;Veshnyaki~hjii;Vatutino~hiigihjgkg;Vagonoremont~hfhgii;Troparëvo;Tyoply Stan;Tekstil’shchiki;Taganskiy;Sviblovo;Strogino~gghg;Solntsevo~jh;Sokol’niki;Sokol@55.80;Slobodka;Shchukino;Severnyy~ffgfghgigjhghhhihjhkigihiiijikjgjhjijjjkkhkikjkkliljlk;Setun’~gfhfieif;Semënovskoye;Rublëvo~egfcfdfefffgfhgdgegfggghhdhehfhgieifigiiji;Rostokino;Ramenki;Kotlovka;Annino@55.58/37.60~fhfigi;Pokrovskoye-Streshnëvo;Ryazanskiy;Novo-Peredelkino~jhjikh;Otradnoye@55.87;Ostankinskiy;Orekhovo-Borisovo Severnoye~fi;Ochakovo-Matveyevskoye~gfgg;Novyye Kuz’minki;Novyye Cherëmushki;Novokuz’minki;Novokhovrino~igjh;Novogireyevo~fjgi;Nikulino;Nikol’skoye@55.68;Mikhalkovo~gfhe;Matveyevskoye;Mar’ino;Yaroslavskiy~gigjhhhihjifigjf;Lyublino;Luzhniki;Likhobory;Lianozovo~ihiijhjijjkikjlj;Leonovo;Leninskiye Gory;Tsaritsyno;Lefortovo;Kuz’minki;Kuskovo;Kur’yanovo;Kuntsevo~ffgegfhdhehf;Biryulëvo Zapadnoye~fgfhgggh;Presnenskiy;Kozhukhovo;Kozeyevo;Kolomenskoye;Khoroshëvo-Mnevniki;Kastanayevo;Kapotnya~figihi;Izmaylovo~hj;Ivanovskoye~gihiiiijjijj;Gol’yanovo~gigjhiihiiijjgjhjijjjkkhkikj;Fili;Dorogomilovo;Davydkovo;Cherëmushki;Brateyevo~gi;Bol’shaya Setun’~gfhfieif;Bogorodskoye;Biryulëvo~fggfhihj;Bibirevo~ihiiji;Babushkin~gjhihjhkihiiij;Amin’yevo;Alekseyevka~eheifhfigihi;Levoberezhnyy~hfih;Chertanovo Yuzhnoye~gi;Zagor’ye~ehfgfhgghj;Orekhovo-Borisovo~fhfifj;Metrogorodok~gjjh;Vostochnoe Degunino;Obruchevo
Mosul|IQ|Al Mawşil al Jadīdah~lelflg
Mueang Nonthaburi|TH|Bang O~fffgfhgfggghgigjhehfhgidieifigjg
Mumbai|IN|Gorai~ijjijjki;Dhārāvi;Borivli~gkhkigijikiljijjjkjl;Powai
Munich|DE|Pasing~egfg;Bogenhausen
Muntinlupa|PH|Tunasan~ghgigjhkhlilim;Putatan~gkhlhmkk;Cupang~gghgilimji;Bayanan~gkhlhmkkkl;Poblacion~fffgfhgegfggheieif;Ayala Alabang~gehehfifigjg
Murcia|ES|El Palmar~ec
Musashimurayama|JP|Yokota~ggghhfjhji
Musashino|JP|Sakai@35.71~fgfhggghgihg
Mykolayiv|UA|Bohoyavlenskyi
Myoko|JP|Arai@37.00~ldle
Nacka|SE|Boo~fjgjhjjfjgjhjj
Nagaoka|JP|Tochio-honchō~cjckdkdlfmgmhfhmhnifimjgkhkikjkkklkmliljlkllmjmk
Nagareyama|JP|Minaminagareyama~fgfjggghgjhfhgifig
Nagoya|JP|Haruta~dhegehfggghfhgifig
Nairobi|KE|Pumwani;Lang'ata~fhgfgghg;Imara Daima Estate~fjgl
Namur|BE|Jambes~iljlkl
Nanaimo|CA|Harewood
Nanchang|CN|Changleng
Nanchong|CN|Gaoping
Nanjing|CN|Xiaolingwei
Nantong|CN|Jinsha
Nanto|JP|Fukumitsu~ecfcgchcicidjdkfkgkh;Nanto-shi~gkglhkhljejfjg
Naples|IT|Vomero;Soccavo~hf;Secondigliano~ihii;San Giovanni a Teduccio;Posillipo;Ponticelli~gi;Poggioreale~ii;Piscinola~ih;Pianura~ggih;Miano;Fuorigrotta;Barra~gi;Bagnoli~ifigjg;Stella;San Carlo All'Arena;Chiaia;Chiaiano~hf;Vicaria;San Ferdinando;Pendino;Arenella;Avvocata;Montecalvario;Scampia~ih;San Pietro a Patierno~hiii;San Lorenzo
Nashville|US|Hermitage@36.20~gjhjijjjkhkikj
Nasimshahr|IR|Nasīm Shahr
Nasukarasuyama|JP|Karasuyama~fe
Nasushiobara|JP|Kuroiso~dkdlehkgle
Navi Mumbai|IN|Airoli~ffgfgkhfhghjhkhligijikjhjijj
Navotas|PH|Tanza~dddeecedeeefegfcfdfefffhihii
Navsari|IN|Vijalpor
Nawāda|IN|Bhadauni~gehdid
New Taipei City|TW|Yingge~hfifjgjhjikhkilhli;Danshui~fkgkglhlhmilim;Shulin~ieifjekemd;Banqiao~emfl;Sanxia~cicjeg;Sanzhi~cjdidjdk;Xizhi~eeeffeglhihjhkihiiijjhjikgkhlh
New York City|US|Astoria;Bath Beach;Baychester~ii;Bayside@40.77~hjiiijjhji;Bensonhurst;Borough Park;Brighton Beach~cf;The Bronx;Brooklyn;Brooklyn Heights~gehe;Brownsville@40.66;Bushwick;Cambria Heights~ii;Canarsie;Chinatown@40.72~ff;College Point;Coney Island~cfcg;Corona@40.75;Cypress Hills;Dyker Heights;East Elmhurst;East Flatbush;East New York;East Tremont;East Village;Elmhurst@40.74;Emerson Hill;Far Rockaway~bgbhcfcgchcidhdieheifhfigihi;Flatbush;Flatlands;Fordham;Forest Hills@40.72;Fort Hamilton~jg;Fresh Meadows;Glendale@40.70;Graniteville~ihiijh;Gravesend;Great Kills~dhdidjdkdlek;Greenpoint;Harlem~hf;Hell's Kitchen;Hillside@40.71/-73.79;Hollis;Howard Beach;Hunts Point;Jackson Heights;Jamaica;Kensington;Kew Gardens;Kings Bridge~igjg;Laurelton;Long Island City;Manhattan@40.78~ig;Mariners Harbor~hfhhhiigihjg;Maspeth;Melrose@40.82;Middle Village;Morris Heights;Morrisania;Mott Haven;New Springville;Ozone Park;Park Slope~ie;Parkchester;Port Richmond@40.63~igihjfjg;Queens Village~ijjijj;Queens;Rego Park;Richmond Hill;Ridgewood@40.70;Rosedale@40.66;Rossville@40.55~cidihf;Sheepshead Bay;South Ozone Park;Springfield Gardens;Staten Island~dhdidjdkek;Sunnyside@40.74;Terrace Heights;Throgs Neck~gjhj;Tremont;Unionport;University Heights~jg;Upper West Side;Van Nest;Wakefield@40.90~hiifjg;Washington Heights~ig;Whitestone~ijjj;Williamsburg@40.71;Woodhaven;Woodrow~dhdieheiejekel;Woodside;Manhattan Valley;Morningside Heights;East Harlem;West Village~hg;Briarwood;Times Square;Gramercy Park;Kew Gardens Hills;Financial District~ffgf;Sunset Park~ifjf
Newcastle upon Tyne|GB|Gosforth
Niakoul Rab|SN|Jaxaay Parcelle Niakoul Rap
Nice|FR|Saint-Roch;Les Moulins~hgifigjfjg;Plaine du Var~gghfhgifig
Nieuw-Vennep|NL|Nieuw-Vennep - Getsewoud
Niigata|JP|Shirone~ejekfk;Niitsu-honchō~figjgkiiij;Maki~fefffhfifjgj;Kameda-honchō
Nijmegen|NL|Lindenholt~fggghfhgih
Nikkō|JP|Imaichi~cecfcgchdgdhfmgm
Ningbo|CN|Zhaobaoshan
Nishio|JP|Ishiki~egfffggfifjf
Nishitokyo|JP|Tanashichō~ggghig
North Vancouver|CA|Lower Lonsdale;Central Lonsdale~lf
Norwich|GB|Bowthorpe
Nottingham|GB|Basford~hf
Nouakchott|MR|Ksar;Tevragh Zeina
Novosibirsk|RU|Akademgorodok~ekelemfcfdfefffgfjfkflfmgcgdgegfgggigjgkglgmgnhdhjhkhl
Nāgercoil|IN|Āchāripallam Vāniyakudi
Odesa|UA|Cheremushky;Moldavanka
Ogōri|JP|Yamaguma~dhehfhghhhhijg
Omaezaki|JP|Ōyama~lglkll
Ottawa|CA|Alta Vista;Bridlewood;Centretown~jh;Gloucester;Kanata;Nepean;Ottawa South;Stittsville;Vanier@45.44~ifjgjhjikh;Orléans~kg;Fallingbrook~jfjgkfkgkhkikjlflglh
Oxford|GB|Cowley
Padua|IT|Arcella
Palakkad|IN|Ambikāpuram~gghgihjh
Pallāvaram|IN|Pammal~gfhfigih;Anakaputhur~gfgghgigihii
Palm Springs|US|Lake Worth Corridor~eheigghi
Palma|ES|Son Rapinya~hfif;Sant Agustí~eefegehfifjfkf
Palmetto Bay|US|Cutler~ggijikiljjjk
Pamplona|ES|Iturrama~gf;Ermitagaña~gghg;Primer Ensanche;Segundo Ensanche
Panama City|PA|Tocumen;Río Abajo~ihjfjgjh;Pedregal@9.07~hf;Parque Lefevre~igjfjg;Las Cumbres~fhfigihe;La Cabima;Juan Díaz~igjg;El Chorrillo~fggfgghfifjeke;Curundú~gfhfiejekd;Ancón~egfffggfhehfiejekd;Alcalde Díaz~ffgegfhfifig;Nuevo Belén
Panjin|CN|Panshan
Panvel|IN|Kharghar~gghgjfkfkg
Paramaribo|SR|Rainville;Flora~djehfd;Blauwgrond;Munder Buiten;Tammenga;Welgelegen;Beekhuizen~ch;Pontbuiten~djefegehfdfeff;Latour~djegehfdfeff;Weg naar Zee
Paranaque City|PH|Baclaran~fggehiidieifigihiijgjh;Banco Filipino Homes~ffggghgigjgkhl
Paris|FR|Paris 15 Vaugirard;Paris 03 Temple;Paris 12 Reuilly;Paris 11 Popincourt;Paris 16 Passy;Paris 05 Panthéon;Paris 07 Palais-Bourbon;Paris 09 Opéra;Paris 14 Observatoire~gh;Paris 20 Ménilmontant~hi;Paris 06 Luxembourg;Paris 04 Hôtel-de-Ville;Paris 13 Gobelins;Paris 10 Entrepôt;Paris 08 Élysée;Paris 19 Buttes-Chaumont~ig;Paris 18 Buttes-Montmartre~ii;Paris 02 Bourse;Paris 17 Batignolles-Monceau;Paris 01 Louvre;Quinze-Vingts;Picpus~gi;Paris 10e Arrondissement~jh;Hôpital Saint-Louis~jh;Porte Saint-Denis;Porte Saint-Martin;Saint-Vincent de Paul~ih;Paris 11e Arrondissement;Folie Méricourt;Roquette;Saint-Ambroise;Sainte-Marguerite@48.85;Paris 12e Arrondissement~hghiih;Bel-Air~hh;Paris 13e Arrondissement~gh;Croulebarbe~gg;Gare;Maison Blanche~gggh;Salpêtrière
Parma|IT|Pablo
Pasir Gudang|MY|Kampung Pasir Gudang Baru~hfig;Masai~hfhgifjhkh
Peabody|US|South Peabody~gfggghgijh
Pearl City|US|Waiau-Pacific Palisades
Perth|AU|Scarborough;Gosnells;Canning Vale;Ballajura;Willetton;Ellenbrook;Dianella;Duncraig;Morley;Thornlie;Landsdale
Pervouralsk|RU|Talitsa@56.88~didjdkff
Petaling Jaya|MY|Kota Damansara~gfhfifjg;Damansara Damai~gghghhhiihiijhjiki;Bandar Sri Damansara~ihjhkh;Tropicana Indah;Ara Damansara~fggghfif;SS2;Bandar Utama
Philadelphia|US|Cobbs Creek~gg;Elmwood~efffgfhg;Fishtown~gihj;Haddington~gg;Hartranft;Kingsessing~gghg;Overbrook~fghfifigjfkf;Pennsport~giii;Point Breeze;Port Richmond@39.99~fhgihj;Rittenhouse;Strawberry Mansion;University City@39.95;Wharton;Whitman~gi;Bustleton;Fox Chase~gfhfhgigihjh;Frankford@40.01~fhgigj;Holmesburg~eheififjfkgjgkhk;Hunting Park;Juniata Park;Lawndale@40.05~igjg;Logan@40.03;Nicetown-Tioga;Olney@40.04~ihjh;Oxford Circle~ig;Parkwood Manor~ehfhfighgigjhhhihjhkihjgjhkhlh;Rhawnhurst;Somerton@40.12~hehfhiifiiijjfjgjhjijjkfkgkhkikjkklflglhliljlkmfmgmhmimjngnh;Tacony~fhfifjgjgkglhkhl;West Oak Lane~hjigiiijjejfjgjhjikekfkglelf;Wissinoming~gigjgkhk;East Mount Airy~ieihiijejfjgjhjikfkgkhlflg;Center City;Lower Moyamensing
Phnom Penh|KH|Boeng Kak Pir
Phoenix|US|Deer Valley~effeffgdgegfhdhehfidieifjcjdjekckdkeldle;Maryvale~idieifigihii;Alhambra@33.50~ig;Ahwatukee Foothills~cjckdjdkejekfifjfkgigjgkhihjhkhliiijikiljjjk;Encanto;Central City
Phuket|TH|Ban Talat Yai;Ban Talat Nua~if;Wichit~if
Pimpri-Chinchwad|IN|Pimpri
Plymouth|GB|Plymstock
Podolsk|RU|Klimovsk~bgbhbicfcgchgm
Pointe-Noire|CG|Loandjili
Poltava|UA|Podil@49.60;Kyivskyi@49.61;Shevchenko
Pomezia|IT|Torvaianica~gihi
Ponmana|IN|Ayanavelikulangara Vadakku~fifjgigjgkhihjigih
Porac|PH|Manibaug Pasig~kekfldle
Porbandar|IN|Chhaya
Port Dickson|MY|Lukut~hmimjl
Port Said|EG|Al-Manākh
Port-de-Paix|HT|Ti Port-de-Paix
Portland|US|Lents~fgfh
Porto|PT|Paranhos~ii;Lordelo do Ouro~ghgi;Campanhã~figihiih;Bomfim~gihiii;Aldoar~ig
Portsmouth|GB|Southsea
Potsdam|DE|Babelsberg;Stern~gkhjij
Prachin Buri|TH|Prachin Buri Town~cidd
Prague|CZ|Žižkov;Záběhlice;Vysočany;Vršovice;Střížkov;Stodůlky~fc;Staré Strašnice;Smíchov;Řepy~ecjd;Prosek;Nusle;Nové Město;Modřany;Michle;Libeň;Letňany~jkkjlhlilj;Krč;Královské Vinohrady;Košíře;Kobylisy;Hostivař~diei;Horní Měcholupy~dheheihkhlimin;Holešovice;Hlubočepy;Háje~dieififj;Dejvice;Chodov~ejfj;Braník;Bohnice;Černý Most~ejekflfmhkhlhmiiijikjikh
Pretoria|ZA|Mabopane~fdfefffggcgdgehchdheicidiejcjdjejfkckdkeld;Ga-Rankuwa~deedeefcfdfegcgdgehchdheibicidjcjdjekckdkekfldlelflglhmemf
Pune|IN|Khadki;Shivaji Nagar
Pushkino|RU|Zavety Il’icha
Pyongyang|KP|Man’gyŏngdae-ri~fggfidiejcjdje
Qianjiang|CN|Zhoubai
Qingpu|CN|Xiayang~chcidhdjegekhdic
Qom|IR|Shahrak-e Pardīsān
Queluz|PT|Massamá~fhggghgihghhih
Quetta|PK|Kot Malik Barkhurdar
Quezon City|PH|Talipapa~hfhgifigjfjg;Novaliches Proper~gfhehfifigjijj;Bagong Pagasa;Commonwealth;Bagong Silangan~iijijjkgkikjlhlimi
Québec|CA|Beauport~gigjgkgl;Charlesbourg;Sainte-Foy~cicjckdhdidjdkdlehejekfk;La Haute-Saint-Charles~hdjf;La Cité-Limoilou;Les Rivières;Sainte-Foy–Sillery–Cap-Rouge~bfbgbhbicfcgchcicjckdfdgdhdidjdkdlefegeheiejekelfffgfhfifjgf;Cap-Rouge~cfcgchcicjdfdgdhdidjdkefegeheiejekelfffgfhfifjfkflgfggghgigjhf
Raipur|IN|Birgaon~jcjdjejfkckdkekfldlelfmemfmg
Raleigh|US|West Raleigh
Rawang|MY|Bandar Country Homes~figfggghhfhgifig;Bandar Tasik Puteri~ehfgfhfigegfggghgihfhghhhiii
Reading|GB|Lower Earley~egeheifhfighgihiiiijjjkjkkmi
Regina|CA|Arcola East;Dewdney East
Richmond|CA|Brighouse-City Centre;Broadmoor;Seafair;Steveston~cfcgdedfdgdhegeheifhfi;Blundell
Riga|LV|Dārzciems~cjfl
Rio de Janeiro|BR|Sepetiba;Ipanema@-22.98;Freguesia~kekflelflglhmfmgmhmimj;Cordovil~iiij;Leblon;Botafogo~hlik;Copacabana;Acari;Barra da Tijuca;Rocinha;Vidigal;Estácio;Catete~hk;Santa Teresa@-22.92;Taquara@-22.93
Riyadh|SA|‘Irqah
Rochester|GB|Strood
Rockingham|AU|Baldivis~kgkhkjlilj
Rome|IT|Tor di Quinto;Nomentano;Acilia-Castel Fusano-Ostia Antica~hfjfkfkglf;Esquilino;Infernetto;Casal Palocco;Della Vittoria;Ostiense;Portuense;Trionfale;Gianicolense;Appio Latino;Pinciano;Labaro~mi;Malafede~je;Casal de' Pazzi~il;Giardinetti-Tor Vergata~giil;Casal Bertone
Rostock|DE|Kröpeliner-Tor-Vorstadt
Rotterdam|NL|Schiebroek~hgifig;Ommoord~gjhjhkihiijiki;Groot IJsselmonde~ghhhiijh
Rufisque|SN|Rufisque est~hj
Saanich|CA|Gordon Head~gigj;Carey
Sado|JP|Ryōtsu-minato
Sagamihara|JP|Aihara~idieifigihiiijikjdjejf;Bunkyo~gjiijiki
Saguenay|CA|Chicoutimi;La Baie;Jonquière
Sagunto|ES|Grao de Murviedro
Saint John|CA|Saint John West
Saint Petersburg|RU|Sosnovka;Uritsk~fi;Staraya Derevnya;Sosnovaya Polyana~fcfdfeffgdgegfgghdhe;Shushary;Rybatskoye~hjhkijikilimjijjjkjljm;Ozerki;Novaya Derevnya;Komendantsky aerodrom;Kupchino;Kolomyagi;Grazhdanka~ll;Gorelovo~djdkeiejekfhfifjfkflgfghgigjgkhchdhehfhihjhkicidieifigiiijjd;Dachnoye~dheg;Avtovo;Obukhovo~ij;Kurortnyy~gkglhjhkhlihiiijikiljfjgjhjijjjkjlkekfkgkhkikjkkklldlelflglhliljlkmfmgmhmimj;Chernaya Rechka;Untolovo;Petrogradka;Vasyl'evsky Ostrov;Parnas~jgkgkhlhlimhmimjni;Kalininskiy;Krasnogvargeisky~fifjfkgjgkhkijjj;Admiralteisky;Krestovskiy ostrov;Akademicheskoe;Finlyandskiy;Centralniy;Svetlanovskiy;Sampsonievskiy
Saint-Denis|FR|Pierrefitte-sur-Seine~hiii
Saitama|JP|Yono;Iwatsuki~hiigjgjh;Sashiōgi~hgigjfjgjhji
Saito|JP|Tsuma~gjijjj
Sakai|JP|Maruoka~efikilimjgjhjijkjljmkhkikjkkkllhli
Sakuragawa|JP|Makabe~eefdheie;Iwase~geglhehkhlieikiljekfkhlglhljlk
Sakura|JP|Ujiie~fdfefffggcgdgegfgggigkgljc
Salem|IN|Kondalampatti~chci
Samambaia|BR|Pôr do Sol~gdhchdheicidihiijcjdji
Sama|ES|La Felguera~hdje
San Diego|US|La Jolla~ldlelflgmemfmgmh;Mira Mesa~kfle;Rancho Penasquitos~hjiejdjekekfkhkilelflglhlimfmg
San Fernando|PH|Telabastagan~egfggghgihiiijji;Bulaon~hihjiiijjhjijjjkkj
San Francisco|US|Chinatown@37.80~ikjk;Mission District;Parkside~ef;Noe Valley;Visitacion Valley~fkggghgi;Bayview-Hunters Point~dlejfh
San Jose|US|Alum Rock
San Mateo|PH|Malanday@14.71/121.13~ekfmhkjjkilglhmh
San Pablo|PH|Del Remedio~hfifigjf
San Vicente de Tagua Tagua|CL|San Vicente
Sandy|US|Sandy Hills~iijh
Sanmu|JP|Narutō~ehfgfhgfgghe
Sano|JP|Tanuma~hkidikjjjkkkljlkmimjmknhni
Santa Clarita|US|Canyon Country
Santa Rosa|PH|Pulong Santa Cruz~cgchdfdgdhdiefeheifefffigegfhfhgifigihjh
Santiago|CL|Renca;Quilicura~jdjekekfkgkhkilflglh;Peñalolén~cicj;Ñuñoa;Maipú~figj;La Pintana~dfdgefegehfffggfgihfhiiiijjk;Lo Prado
Santo Domingo|DO|Villa Francisca~ii;Villa Consuelo~ij;Cristo Rey;Ciudad Nueva;Bella Vista~gfhfifig
Sanyo-Onoda|JP|Onoda~hlimmjmk
Sasaguri|JP|Wakasugi~ekfighhgjejfke
Saskatoon|CA|Nutana Sector;Core Neighbourhoods;Lakewood;University Heights;Confederation;Lawson;Stonebridge
Sassari|IT|Monte Rosello
Sayreville|US|Sayreville Junction~jh
Seattle|US|Columbia City~gihijhkh
Seoul|KR|Siheungdong~edeeeffdfefffgfhfifjfkflgegfgggigj
Serekunda|GM|Manjai Kunda;Kotu;Faji Kunda;Bununka Kunda;New Jeshwang;Talinding
Seremban|MY|Taman Senawang Indah~ekfkflfmglgmgnhlhmhniliminjljmklkmll;Seremban 2;Bandar Sri Sendayan~cjdhdieeefegfdfeffgdge
Sevastopol|UA|Korabelna Storona
Shah Alam|MY|Kampung Baru Subang;Elmina~jg;Denai Alam~he;Setia Alam~fhfiggghhgifigjfjgkfkg
Shanghai|CN|Zhabei;Yangpu;Yanghang~ggghgihfhghhhiieifigihii;Xuhui;Songnan~ggghhghhhiigih;Qibao~fefffggcgdgegfhchdhehficidieifjcjdje;Putuo~jbjcjdkckdke;Pudong;Pengpu;Minhang~gfgghehfidieif;Miaohang~igihii;Jinqiao~lmmkmlnj;Jing’an@31.22;Hongkou;Gucun~ecedeefdfefffgfhgdgegfggghgihdhehfhghhhiifigihjgjh;Dachang@31.31~hchdicidieifigjh;Changning@31.22;Gaojing~hhigih;Changzheng~ecedfbgbhdibicidjcjdjekdkekf;Huajing;Huangpu;Puxi
Shantou|CN|Chenghua
Sharjah|AE|Al Majaz;Halwan
Sheffield|GB|Nether Edge;Fulwood~ehgchchdicidjd;Burngreave~glhk
Shenyang|CN|Hushitai;Dongling~hmim
Shenzhen|CN|Songgang~hfieifigjejfjgkdkekfkgkhkikllelflglhliljlkmfmgmhmimj;Shekou;Shajing;Nantou@22.54;Longgang@22.72~gmgnhlhmhniliminjmjnkmlhlmmgmhmimjngnhninj;Xixiang@22.59;Fuyong~gc;Shahe@22.55;Maozhou~ieifigihjejfjgjhjikfkgkhkilflglhmfmgmh;Gongheyong~hdhehfhgieifigjejfjgjhjikfkgkhkilflglhlimgmhmingnhni;Tantou@22.75;Sanjianzai~dddeedeefcfdgchchdhehfhgieifigihjfjgkfkg;Houhai;Gangxia;Xili;Shajing Residential District;Shajing Town;Bao'an;Shenzhen City Centre;Lequn;Bao'an Centre;Guanlong;Shenzhenwan;Shawei;Zhuzilin;Wushipai;Luohu District
Sherbrooke|CA|Rock Forest~gc
Shibetsu|JP|Minamishibetsuchō
Shikokuchūō|JP|Kawanoechō~fngn
Shillong|IN|Nongthymmai;Laitumkhrah
Shimada|JP|Kanaya~fffggegfhehfidiejdjekdldmjnj
Shimanto|JP|Nakamura~jb
Shisō|JP|Yamazakichō-nakabirose~gdhdidjd
Shūnan|JP|Tokuyama~cfcghkim
Silivri|TR|Kavaklı~elfkflgkglhkik
Simferopol|UA|Stare misto
Singapore|SG|Yio Chu Kang;Yew Tee;Ulu Bedok;Toa Payoh New Town;Tiong Bahru Estate;Thomson;Tanglin;Tampines Estate;Sungai Simpang;Serangoon Garden;Serangoon;Sembawang Estate;Punggol;Paya Lebar;Matilda Estate;Marsiling;Loyang;Keat Hong Village;Kampong Pasir Ris;Kampong Loyang;Kembangan;Kallang;Hong Kah;Geylang;Bukit Timah;Bukit Merah Estate;Brickworks Estate;Boon Lay;Bishan New Town;Bukit Batok New Town;Hougang New Town;Jurong East;Jurong Town;Jurong West;Kaki Bukit Estate;MacPherson;Outram Park;Serangoon New Town;Simei New Town;Tampines New Town;Yishun New Town;Woodlands;Kangkar;Marine Parade;Ang Mo Kio New Town;Bukit Panjang New Town;Bedok New Town;Clementi Housing Estate;Pasir Ris New Town;Queenstown Estate;Telok Blangah;Choa Chu Kang New Town;Novena;Eunos;Sengkang New Town;Fajar;Saujana;Bangkit;Margaret Drive;Jelebu;Senja;Anak Bukit;Peng Siang;Teck Whye
Sivakasi|IN|Tiruttangal~djekel
Skopje|MK|Saraj;Gjorče Petro;Šuto Orizare;Butel;Čair;Kisela Voda~dgegfgfhgihihj
Sochi|RU|Kudepsta;Khosta;Adler
Socorro|US|Socorro Mission Number 1 Colonia
Solihull|GB|Shirley~bichckdgeeeffdfegdheieif
Solingen|DE|Ohligs~fggfig
Solna|SE|Råsunda~gghfhghjigij
Soo|JP|Sueyoshichō-ninokata~cidkelhlhmikiljijjjkki
South Jordan|US|South Jordan Heights~fgfhheidieifigihiijf
South Portland|US|South Portland Gardens~gfheifigihiijgjhjikh
Spokane Valley|US|Opportunity~kd
Sri Jayewardenepura Kotte|LK|Pita Kotte~gfifig
St. John's|CA|Central St. John's;West End@47.53~gfghhfhg;East End
Stockholm|SE|Vasastaden~hgihji;Södermalm;Rinkeby~hijg;Östermalm~hjjh;Kungsholmen~ig;Hässelby Villastad~gdgegfhchdhehfibicidieifiijbjcjdjejfkckdke;Bromma;Årsta;Tensta~ih
Stockport|GB|Bredbury~ih
Stuttgart|DE|Stuttgart Mühlhausen~hihjiiijjhji;Stuttgart Feuerbach;Stuttgart-Ost
Subang Jaya|MY|Putra Heights~fefjgdgegggigjhdje;Bandar Sunway~hhhihjigii;Bandar Kinrara~jh
Sugar Land|US|New Territory~eeefheif
Sumedang|ID|Sumedang Utara
Sumy|UA|Kovpakivskyi;Zarichnyi
Sunshine Coast|AU|Buderim;Maroochydore
Surat|IN|Amroli
Surrey|CA|Cloverdale;Fleetwood;Fraser Heights~hjjgjhji;Guildford~jhjijj;Newton~cfdfef;South Surrey~ekelflgbglhc;Strawberry Hill~cfcgdfdgefegfefffggegfhehfhg;Whalley;Surrey City Centre
Sydney|AU|Westmead~hihjigihii;Wahroonga~fghgihjhjikikjliljmimj;Surry Hills;Strathfield~jh;Seven Hills~hi;Saint Ives~lhmhnhni;Ryde~gfhf;Rockdale;Quakers Hill;Mount Druitt;Mosman;Miranda;Merrylands;Mascot;Marrickville;Maroubra;Manly;Lidcombe~ihiijh;Lakemba;Kogarah;Kensington;Granville~iiij;Fairfield;Epping@-33.77~ihii;Engadine~cfcgchdedfdgjekekflfmg;Eastwood~fgfhgg;Earlwood;Cronulla;Coogee;Chatswood;Castle Hill~iilimi;Carlingford~fhggghhfig;Burwood@-33.88;Blacktown;Bexley;Baulkham Hills~ggghgihihj;Bankstown~dfef;Auburn~iiijjhjijj;Ashfield;Randwick;Dee Why;Sydney Central Business District;Kingsford;Glenmore Park~bgbhbibjcjck;Kellyville~llml;Cherrybrook~gihghiigihiijgjhkgkhlglhmgmh;Prestons~gfgghdhehfibicidieifigiijcjdjejfjgjhjikckdkekfkglf;Glenwood;Cabramatta~figfggghgi;Campsie;Casula~didjeiejekfifjfkflgfgigjgkglhihjhkih;Cranebrook;Greenacre;Greystanes;Yagoona~dfef;Punchbowl~eefe;St Clair~cfcgchdedfdg;Hurstville;West Pennant Hills~gghiii
Syktyvkar|RU|Ezhva
Szczecin|PL|Drzetowo-Grabowo;Świerczewo
Szeged|HU|Újszeged
São José|BR|Campinas@-27.59~figihiiijikjlj
São Paulo|BR|Vila Mariana;Vila Maria;Tucuruvi~lg;São Miguel@-23.49~ifigihjf;Santo Amaro@-23.65;Pinheiros@-23.57;Perus~hjhkieifigihiiijjejf;Parelheiros~gnhf;Freguesia do Ó;Liberdade;Lapa@-23.52;Jaraguá@-23.44~ijjijj;Itaquera;Ipiranga;Guaianases~giii;Campo Limpo~gfig;Brás;Bom Retiro;Ermelino Matarazzo~igihiiijjhjikh;Itaim Paulista~ghhiiijhkh;São Mateus@-23.61~egfgfh;Sapopemba~fhfigggh;Tatuapé;Consolação;Pirituba;Limão;Jardim Paulista;Santana@-23.49;Itaim Bibi;Moema;Grajaú@-23.77~dkdlekelemfkflfmgkglgmgnhkhlhmijikiljjjk;Artur Alvim;Anhanguera~fffgfhgegfgghehfhgieifjfkfkgkhlg;Cidade Dutra;Capao Redondo~fggfhfhgifig;Casa Verde;Iguatemi~fhfifjfkflfmgigjgkglgmhjhk;Sao Lucas~ghgi;Socorro@-23.69;Rio Pequeno~ifigjg;Carrao;Agua Rasa;Alto De Pinheiros;Cidade Lider;Aricanduva;Jaçanã~gihiiijijjkfkikjljlk;Jaguara~hgifig;Lajeado@-23.53~fihi;Jabaquara;Jose Bonifacio;Cidade Ademar;Barra Funda;Belem;Brasilandia~jhjjkhkikjkkliljlkmj;Butanta;Campo Grande@-23.67;Cangaiba~hgihii;Cambuci@-23.56;Campo Belo@-23.63;Cursino;Mooca;Vila Prudente~gh;Morumbi;Pedreira@-23.71~dlejekfifjfkgjgkhj;Mandaqui~jgjhkgkhkilglhli;Cachoeirinha@-23.45~jhjikgkhkikjlglhlilj;Jardim Angela~egfffgfhgfgghfifig;Pari;Vila Formosa;Vila Guilherme;Vila Jacui~jgjhjikgkh;Vila Matilde;Vila Medeiros~hiii;Santa Cecilia;Parque Do Carmo;Perdizes@-23.54;Ponte Rasa~jh;Raposo Tavares~gggihehfhgieifigihjgjhji;Sao Domingos~gghfhgif;Se;Vila Leopoldina;Jaguare~gghg;Cidade Tiradentes~didjdkdleiejekelemfifjfkflgigjgkhihjhkii;Bela Vista@-23.56;Jardim Helena~igihiiijjgjhjijj;Jardim Sao Luis;Republica;Sacomã~fhgihiii;Sao Rafael~gfggghgigjgkglhfhg;Vila Andrade;Vila Curuca;Bosque Saúde
Sōsa|JP|Yōkaichiba~ggie
Taguig|PH|Upper Bicutan~ejfhflggghhfhg
Taichung|TW|Wufeng~elfdfmgdgmhd
Tainan|TW|Yongkang
Taipei|TW|Neihu~jjkjkkljlkmimjmkninj
Taizhou|CN|Jiaojiang
Takasaki|JP|Yoshii~bgbhcecfcgchcidedfdgdhdidjeeefegeheiejfffhfifjgfgjhfhjjf;Kanekomachi~gjhihjifigiiijjejk
Tallinn|EE|Pirita;Nõmme;Lasnamäe;Mustamäe;Kesklinn;Haabersti;Kristiine;Põhja-Tallinn
Tambaram|IN|Rajakilpakkam~dhegig;Perunkalattu~ffgdgegfhdhehfhgidieifigjejfjgjh
Tampere|FI|Hervanta~cicjckcldgdhdidjdkdleeefegeheiejekelfefffjfkflgegjgkglhkikjk;Pohjois-Hervanta~cjckdgdhdidjdkdleeefegeheiejekelfefffjfkflgegjgkhehkikjk
Tamura|JP|Funehikimachi-funehiki~kekflelfmfmgngnh
Taoyuan|TW|Bade~gjhj;Neili
Taranto|IT|Paolo VI~hl
Tarlac City|PH|San Miguel@15.44~ecedeeefegeheiejfbfcfdfjfk
Tashkent|UZ|Yunusobod~jikilj;Chilanzar;Sergeli~bgcfckdfdkdleeekfdfk
Tatsuno|JP|Tatsunochō-tominaga~hjhkhlidikilimjdjijjjkjljmkekjkkklkm
Tauá|BR|São João dos Inhamuns
Taytay|PH|San Juan@14.56~hgihjiki
Tehran|IR|Shahrak-e Qods;Tajrīsh;Vaḩīdīyeh@35.71;Shahrak-e ‘Alā’īn~cjdidjeheiejekfgfhfifkgfglhe;Andīsheh~idjcjdkc
Tel Aviv|IL|Jaffa
Tema|GH|Tema New Town
Tempe|US|Tempe Junction~gehejfkflflg
Teresópolis|BR|São Pedro@-22.42~dledeeefegeheiejekel
The Hague|NL|Scheveningen~ijjj;Ypenburg~ghgiigjj
Thiruvananthapuram|IN|Vattiyūrkāvu~gihiigihii;Sreekaryam~id;Venganoor~gihjjgjh;Kudappanakkunnu~hiihjh
Tijuana|MX|La Joya~fgfh;Las Delicias~bhchcidgdhegehffgf;Terrazas del Valle;Villa del Prado 2da Sección~dhehfggfgg
Tiruchirappalli|IN|Pāppākurichchi;Tiruverumbūr
Tiruppur|IN|Andipalayam;Velampālaiyam;Chettipālaiyam@11.17;Boyampālaiyam;Nerupperichchal;Murugampālaiyam;Mannarai;Muttanampālaiyam;Vīrapāndi;Nallūr~jm
Tlajomulco de Zúñiga|MX|San Sebastián el Grande~ihiijhjijjkhkili
Tlaquepaque|MX|Santa Anita~fgggghhgifigihjejfjgjhjikekfkgkhkildlelflglhlimfmgmh
Tokai|JP|Funaishikawa~dkeiejfffggfjejmkh
Tokyo|JP|Toyosu~ckdk;Takanawa;Sumida;Ōji;Ogikubo;Nishinippori;Nishiarai~ig;Minami-aoyama;Komagome;Kanamachi~hiiijhji;Kamata~fdfefifjgegfgg;Itabashi;Ōkubo;Higashigotanda;Tōyō~bjcj;Den’enchōfu~cfdfdgefegehfffgfhgfggghhf;Asakusa;Asagaya-minami;Aoto;Akasaka;Kachidoki;Ikebukuro;Katsushika;Kita;Ōta@35.56~fdfefffifjgegfgg;Nukui;Ōizumi-gakuenchō~hgigih;Ōizumimachi~hgigihii;Hikarigaoka;Sakuradai;Sekimachi-minami~gg;Akatsuka~ihiijh;Narimasu~hgihiijhkh;Takashimadaira~igihiijgjhkg;Hasune~igih;Ukima~igihii;Toshima;Nagasaki@35.73;Sugamo;Yotsuya;Saginomiya;Sasazuka;Kamiigusa;Shimoigusa;Eifuku;Wakabayashi;Yōga~egfggfgg;Nakanobu;Ebara;Ikegami~eeeffefffgfhgf;Nakano@35.70;Minami-ōi~gn;Togoshi;Shimo’ochiai;Ōtsuka;Igusa;Asagayakita;Yoyogi;Ebisu;Funabori~hj;Ichinoe~gigjhj;Hirai;Horikiri;Ōjima;Arakawa;Machiya;Sendagi;Toneri~gghghhhiih;Ōgi;Takenotsuka~hjihii;Aoi~ji;Adachi;Kamiya~ji;Edogawe~gihj;Chiyoda;Setagaya;Shinjuku;Akihabara;Taito;Meguro;Shibuya;Chūō@35.67;Minato City
Toluca|MX|Santa María Totoltepec~ghgihj;San José Guadalupe Otzacatipan~hkijjgjhkgkhlg
Toride|JP|Fujishiro~gihiiijejgjhkf
Toronto|CA|Agincourt North;Bayview Village;Bendale;Cliffcrest;Dorset Park;Humbermede~igihjfjgjhkekfkgle;Etobicoke~dhegehfffgfhgegfgghdhehfidieif;Flemingdon Park;Henry Farm;Hillcrest Village~hfhgigihjgjhkh;Kennedy Park;Malvern~jhki;Milliken~hghhieifigihiijfjgkf;Mimico~effffggf;Oakwood Village;Rouge~hihjhkiiijikjijj;Scarborough Village;Steeles~ifigihjfjgjhkglg;Tam O'Shanter-Sullivan;The Beaches;West Hill;Weston;Woburn;Moss Park;High Park North;Little Portugal;Niagara;Trinity-Bellwoods;Morningside;Eglinton East;Pleasant View;Willowdale;York University Heights~jgjhji;Parkwoods-Donalda;South Parkdale;South Riverdale;North St.James Town;Waterfront Communities-The Island;West Humber-Clairville~eeeffefffggegfgghdhehfhgidieifjdjejfkdke;Banbury-Don Mills;Birchcliffe-Cliffside;Islington-City Centre West~dgegehfffggfgg;Mount Pleasant West;Eringate-Centennial-West Deane~fffggegfgghdhehfidieifigjdjejf;Dovercourt-Wallace Emerson-Junction;Edenbridge-Humber Valley;Newtonbrook East~ih;Newtonbrook West~hfhgifig;L'Amoreaux;Taylor-Massey;Lansing-Westgate;Lawrence Park South;Leaside-Bennington;Mount Olive-Silverstone-Jamestown~gegfhdhehfidieifigjcjdjejfjgjhjikdkekfkgkhkilelflglhlimfmgmh;Mount Pleasant East;Willowdale West~ig;Black Creek~ifigihjfjgjhjikekfkgldle;Rockcliffe-Smythe;Rosedale-Moore Park;Stonegate-Queensway;Danforth East York;St. Andrew-Windfields;Annex;Thorncliffe Park;Victoria Village;Wexford/Maryvale;Westminster-Branson~ifigihjg;Willowdale East;Willowridge-Martingrove-Richview;Church-Yonge Corridor;Brookhaven-Amesbury;O'Connor-Parkview;Kensington-Chinatown;Bay Street Corridor;Agincourt South-Malvern West;East End-Danforth;Englemount-Lawrence;Bedford Park-Nortown;Bathurst Manor~jfjg;Clanton Park;Clairlea-Birchmount;Don Valley Village;Downsview-Roding-CFB;Glenfield-Jane Heights;High Park-Swansea;Kingsview Village-The Westway
Townsville|AU|Kirwan
Toyama|JP|Yatsuomachi-higashikumisaka~edfdgdhdidke
Toyokawa|JP|Kozakai-chō~eeeffdfefffggdgegfggghhiieje
Trois-Rivières|CA|Sainte-Catherine@46.32
Tsubame|JP|Yoshida-kasugachō~cgdh
Tsuchiura|JP|Naka@36.05~ehfdfefffgfhgegfghhfhgig
Tsugaru|JP|Shimokizukuri~ijjjkjkkljlkmj
Tsu|JP|Hisai-motomachi~cecfcgdedfdgdhefegeheifgfhfifjfkgj;Kawage~gkglgmhehfhhhihjhkhlhmifigihiiijikilimjgjhjikg
Tula|RU|Kosaya Gora~dhdiefeg
Turin|IT|Vanchiglia;Borgo San Paolo;Nizza Millefonti~gigjgk;Lingotto~gi;Crocetta;Santa Rita~gg;Mirafiori Sud~dgegehfgfhggghgihgih;Cenisia;Pozzo Strada~ggig;San Donato;Parella~ifigjfjg;Madonna di Campagna~jh;Lucento~hfjh;Vallette~gghfhgifji;Barriera di Milano;Aurora;San Salvario~fifj;Mirafiori Nord~gfhgig;Filadelfia~fgggghig;Barriera di Lanzo~hfjhkh;Città Giardino~ghhh;Porta Palazzo;Vanchiglietta;Circoiscrizione I;Circoiscrizione II~gghg;Circoiscrizione III~gg;Circoiscrizione IV~hgifig;Circoiscrizione V~hf;Circoiscrizione VI~ij;Circoiscrizione VII;Circoiscrizione VIII~gigjgk;Polo Nord;Centro;Barriera di Orbassano~gghg
Tustin|US|Tustin Legacy~gfggghhehfhghhifig
Udupi|IN|Malpe
Ueda|JP|Kamimaruko~bicjckdkekfkgkhjij
Uki|JP|Matsubase~icidieifigihiijcjdjejkjl
Ulanqab|CN|Jining@41.03
Ulm|DE|Eselsberg
Uppsala|SE|Gamla Uppsala
Uruma|JP|Ishikawa@26.42~fggghfif;Katsuren-haebaru~dgegfggfgghf;Gushikawa
Utrecht|NL|Leidsche Rijn~fegegfhehfhgifje
Valdivia|CL|Las Animas
Valenzuela|PH|Malanday@14.72/120.96~hhieifig
Vancouver|CA|Arbutus Ridge~fffg;Grandview-Woodlands~ihii;Hastings-Sunrise~gihiigihiiijjhjijjkikjkkljlkll;Kensington-Cedar Cottage;Killarney~dieheiejfhfi;Kitsilano~jg;Mount Pleasant;Renfrew-Collingwood~hiii;Victoria-Fraserview~eiejfhfifjggghgigj;West End@49.28~if;Downtown Vancouver;Chinatown;Fairview;Dunbar-Southlands~edeeefegehfdfefffgfhfi;Marpole~gegfggghgigjhfhg;Sunset~dkeiejfhfi;Riley Park;South Granville;Downtown Eastside~ih;University Endowment Lands~dfdgdhefegehlg;East Hastings~jh;Renfrew Heights~hiii;Mt Pleasant
Vantaa|FI|Myyrmäki~gegfggghhdheidiejcjdjejfke
Varna|BG|Asparuhovo
Vaughan|CA|Thornhill~hiihiiijjgjhjijj
Vellore|IN|Kātpādi~flkekhkikjlelflg;Thorapadi~dlelflfmglgmhl;Kangeyanallur~fkgk;Kalinjur~lememf;Allapuram~dlelemflfmglgmhl
Venlo|NL|Blerick~figh
Victoria|CA|Victoria-Downtown~hghj
Vienna|AT|Döbling~hehfidieifig;Simmering;Ottakring~ifjfjgkekf;Meidling~ff;Innere Stadt;Penzing~jgkglf;Hietzing~eg;Hernals~ifjfjgkekfkg;Fünfhaus;Floridsdorf;Essling~ej;Aspern;Favoriten;Donaustadt;Währing;Landstraße;Margareten;Mariahilf;Neubau;Josefstadt;Alsergrund;Brigittenau
Vijayawada|IN|Rāmavarappādu
Vila Nova de Gaia|PT|Vilar de Andorinho~cjdlfkflgkhjii;Santo Ovídio;Oliveira do Douro~ekfkgjhi;Canidelo
Vilnius|LT|Fabijoniškės;Naujoji Vilnia;Antakalnis;Naujininkai;Karoliniškės;Pašilaičiai;Pilaitė;Justiniškės;Šeškinė;Lazdynai;Vilkpėdė;Naujamiestis
Vinh|VN|Yên Vinh;Bến Thủy
Vinnytsya|UA|Vyshenka
Visakhapatnam|IN|Vepagunta;Rasapūdipalem;Gajuwaka
Voronezh|RU|Pridonskoy~effgggghigjgjhkfkglelf
Wakayama|JP|Minato~dfdgecedee
Wanzhou|CN|Xintian@30.70;Wuqiao;Wanxian;Shahe@30.83;Tiancheng~jdkekf;Zhoujiaba;Taibai;Zhonggulou;Jiuchi;Pailou;Chenjiaba;Bai’anba;Shuanghekou;Gaofeng@30.71
Warrington|GB|Great Sankey~hfieifjf
Warsaw|PL|Żoliborz;Wola;Włochy~dfdhefffgghg;Wesoła~eiejfigihiigihiijgjhjijj;Wawer~glhkhl;Ursus~chdhehfhfihgifigjejf;Targówek;Śródmieście@52.23;Rembertów~iijijj;Ochota;Mokotów;Kabaty~gihjhk;Bielany~hdhehfif;Białołeka~jgjjkjkk;Bemowo~gejdjejfjg;Ursynów;Praga Północ;Praga Południe
Washington|US|Adams Morgan;Brightwood~ig;Capitol Hill;Columbia Heights@38.93;Dupont Circle;Foggy Bottom~gg;Mount Pleasant@38.93;Park View;Petworth;Pleasant Plains;Shaw;Capitol Riverfront;Central 14th Street / Spring Road;Downtown DC;Golden Triangle;H Street NE;Kennedy Street;Mount Vernon Triangle;NoMa;Northwest One;Southwest Waterfront
Watford|GB|North Watford~ijjhji
Wellington|NZ|Karori
Whitby|CA|Brooklin~feffgegkhdhehkhlidieijikilimjcjdjejjjkjlkdkjkkklliljlkllmf
Wiesbaden|DE|Dotzheim~ic;Biebrich~fhgfgg
Windhoek|NA|Katutura
Winnipeg|CA|St. Boniface;Transcona;Fort Garry;St. James-Assiniboia East;Assiniboine South;Seven Oaks;Inkster;Point Douglas;River East;St. Vital;River Heights;Downtown Winnipeg
Winterthur|CH|Stadt Winterthur (Kreis 1);Seen (Kreis 3);Oberwinterthur (Kreis 2)
Wollongong|AU|Wollongong city centre
Wrocław|PL|Gajowice;Gądów-Popowice Południowe;Pilczyce-Kozanów-Popowice Północne;Gaj;Huby;Krzyki-Partynice;Osiedle Powstańców Śląskich;Przedmieście Oławskie;Karłowice-Różanka;Psie Pole Zawidawie;Szczepin;Biskupin-Sępolno-Dąbie-Bartoszowice;Nadodrze;Ołbin;Osiedle Kosmonautów;Rejon placu Grunwaldzkiego;Rejon ulicy Traugutta;Kozanów;Rejon placu Świętego Macieja;Różanka-Polanka;Śródmieście@51.11;Psie Pole
Wuhan|CN|Wuchang@30.54;Caidian;Pánlóngchéng Jīngjì Kāifāqū~jljmkikjkkkllflglhliljlkllmemfmgmhmimjmkngnhni
Xuzhou|CN|Damiao@34.26~dfdgdhdidjdkdleeefegeheiejekfefffgfhfifjfkgfggghgigjhfhghhhihjihiiji;Dahuangshan~fgggghhfhghhhihjifigihiiijjejfjgjhjijjkfkgkhkikjlg;Yunlong@34.25~egfkgk
Yamaguchi|JP|Ogōri-shimogō~edfcfdfefkgcgdgeglhbhchdheicidiejcjdjekdkeldleme
Yamato|JP|Minamirinkan~fghgigihij
Yangon|MM|Ywar Ma West;Shwe Lin Ban;Pazundaung;Mingaladon;Kyimyindine;Insein;Botataung;Ahlone;Ah Lel;Shan Chaung;Oke Kan;Nyaung;Pawgan;Sinngu;Setsan;Set Ka Lay;Myenigon;Hlaingthaya;Pauk Kone;Min Ga Lar Don Zay;Pyan Lel Nay Yar Cha Htar Ye;Kan Nar Middle;Myo Thit Ka;Kyo Kone East;Saw Bwar Gyi Kone;Taung Thu Kone;Ywar Ma East;Aung San;Da Nyin Kone;Sangyoung;Mingala Tangnyunt
Yantai|CN|Ninghai@37.38;Qingyang@37.50
Yasuj|IR|Mādavān
Yavatmāl|IN|Vadgaon
Yerevan|AM|Davtashen;Avan~ijikjikh;Erebuni;Nor Nork;Ajapnyak;Kanaker-Zeytun~kj;Malatia-Sebastia~gdhd;Kentron;Shengavit~eg;Arabkir
Yokohama|JP|Isogo;Aobadai~gfhfjfjg;Azamino~hjhkieifigiiijjgjh;Sugita~fj
Yokosuka|JP|Kurihama~cidhdiefegekelfefffkflfmglgmhlhm
Yongchuan|CN|Shenglilu;Nandajie;Zhuhai@29.37
Yongzhou|CN|Lengshuitan
Yoshinogawa|JP|Kamojimachō-jōgejima~hfhgigihiiijjgjhjijjkgkhkilhli
Zagreb|HR|Sesvete~didjegehei;Centar
Zapopan|MX|San Francisco Tesistán
Zaporizhzhya|UA|Kosmichnyi
Zaragoza|ES|Delicias@41.65;Almozara;Montecanal;Oliver-Valdefierro
Zhongshan|CN|Shiqi
Zhoushan|CN|Shenjiamen
Zhytomyr|UA|Bohuniya;Korolyov
Zürich|CH|Zürich (Kreis 11) / Seebach~igihjg;Zürich (Kreis 11) / Oerlikon;Zürich (Kreis 10) / Höngg~gfhfif;Zürich (Kreis 4) / Aussersihl;Zürich (Kreis 10) / Wipkingen;Zürich (Kreis 11) / Affoltern~heiejhkhlf;Zürich (Kreis 2) / Wollishofen~ggghgi;Zürich (Kreis 3) / Sihlfeld;Zürich (Kreis 6) / Unterstrass;Zürich (Kreis 9) / Albisrieden~if;Zürich (Kreis 9) / Altstetten~hgigjg;Zürich (Kreis 12)~giiiij;Zürich (Kreis 3);Zürich (Kreis 11)~heihiijhkf;Zürich (Kreis 9)~hfigjgkg;Zürich (Kreis 10)~hfif;Zürich (Kreis 2)~ffghgi;Zürich (Kreis 8)~fh;Zürich (Kreis 7)~hihj;Zürich (Kreis 6)
Århus|DK|Viby
Évosmos|GR|Elefthério - Kordelió~kckdld
Āsansol|IN|Jāmuria
İnegol|TR|Akhisar@40.12~hcicjcjdkckdkmldlelkllmjmk
İskenderun|TR|Denizciler~elemfm
İzmir|TR|Küçükçiğli~idiejcjdjejfkckdkekikjkkkmld;Konak;Karşıyaka;Çiğli~kikjkl;Bornova~glhlimjmkflelflgljlkllmfmgmhmimj;Balatçık~hdheibicidieifigjcjdjejfjgjhjijjjkjmkckdkekf;Karabağlar;Ataşehir@38.49;Bostanlı;Şemikler~lk;Evka-Üç~glhliljlkllellmemfmimjmknfngnhni
Ōamishirasato|JP|Ōami~fbfeffgbgcgdgehbhcibicjcjhkckdkekfkgldlelflg
Ōita|JP|Tsurusaki~djmfmg
Ōsaki|JP|Furukawa@38.57
Ōshū|JP|Mizusawa~icidiejcjdjejf
Ḩawallī|KW|Bayān~ih;Ar Rumaythīyah~ig;Salwá
`;
