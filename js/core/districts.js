// Made by scripts/districts.mjs from GeoNames (CC BY 4.0), OpenStreetMap (© OpenStreetMap contributors, ODbL) and Wikidata (CC0). Names in
// the list of cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country. "@40.71/-73.79": the other
// one is as far north. "~Gh0HghIh1Hi": the squares around it, see patch() in geo.js, that lie in another town and not in this city: gh in the
// closest one, hg, hh and ih in the first of the towns at the end of the line, hi in the second. Without a city: towns that are parts of
// nothing, beside the airport of another one.
export const DISTRICTS = `
's-Hertogenbosch|NL|Maaspoort~Jl
Abbotsford|CA|Townline
Aberdeen|GB|Nigg
Abidjan|CI|Koumassi;Abobo;Marcory
Abu Dhabi|AE|Khalifah A City;Musaffah;Mohammed Bin Zayed City
Accra|GH|Teshi Old Town;Nungua;Osu;Awoshi;New Achimota
Adana|TR|Kireçocağı
Adelaide|AU|Morphett Vale;Paralowie;Parafield Gardens;Adelaide city centre~EkFk
Adıyaman|TR|Altınşehir
Agadir|MA|Dakhla
Agano|JP|Suibara~HnIlmJfkKfj0IfLghiMgh|Niigata
Ajman|AE|Al Ḩamīdīyah~Dg0CghDihEijFjkGlHm;Ar Rumaylah~FiGgh;Al Jurf|Sharjah
Akiruno|JP|Itsukaichi~CiKe0Ch1DgEf2Jgh|Sagamihara;Hachiōji;Hinode
Al Farwānīyah|KW|Ar Rābiyah
Alanya|TR|Konaklı;Cikcilli
Algiers|DZ|Rais Hamidou
Almada|PT|Piedade
Alor Setar|MY|Anak Bukit
Amadora|PT|Olival~0HgJh1Ii;Falagueira~1Ih;Damaia;Buraca~Gi2HiIi;Alfornelos~2Hh1Ih;Alfragide~3Gh2GiHi|Sintra;Odivelas;Lisbon;Oeiras
Amakusa|JP|Ushibukamachi;Hondomachi-hondo
Amami|JP|Naze
Amersham|GB|Amersham on the Hill~Ih
Amman|JO|Wādī as Sīr;Umm as Summāq;Khuraybat as Sūq;Ḩayy Khildā;Ḩayy al Quwaysimah;Al Jubayhah;Ṣuwayliḥ;Marj Al Hamam
Ampang|MY|Taman Melawati~HijIijkJjklKklLl0HhIhJiKjLjk1JhKhiLhiMijkNij2Km|Ulu Kelang;Selayang Baru Utara;Kajang
Amsterdam|NL|Osdorp~Gg;Jordaan;Amsterdam-Zuidoost~0Ii;Noord;Amsterdam Nieuw-West;Amsterdam-Oost;Amsterdam-Centrum;Amsterdam-Zuid~1Gg;Amsterdam-West|Diemen;Amstelveen
Angeles City|PH|Santol~JcdefghijIg0GfgHcIb1Icd|Porac;Mabalacat City
Ankara|TR|Etlik;Batikent~Nf;Çankaya;İncirli
Anshan|CN|Jiupu~0EcFcdGc|Haicheng
Antakya|TR|Narlıca
Antalya|TR|Muratpaşa
Antibes|FR|Juan-les-Pins
Antwerp|BE|Wilrijk;Merksem~Hh;Hoboken;Ekeren~Ii0HjIj;Deurne;Borgerhout;Berchem|Brasschaat
Aomori|JP|Namioka~EmFhiJeKefLfgMg0IeJfKg|Goshogawara
Ar Rayyān|QA|Farīj al Amīr
Arequipa|PE|Ciudad Satelite~Hg;Selva Alegre
Arnsberg|DE|Neheim~Eh
Arujá|BR|Bairro da Penha~GlHkIjJiKhiLghMh0Fl1HdIcJcLd2Mefg;Bairro Parque Nossa Senhora do Carmo~DjEhijFfm0DkElGnHm|Mogi das Cruzes;Guarulhos;Santa Isabel
Arāk|IR|Karahrūd
Asakuchi|JP|Kamogatachō-kamogata~DgHf0IfJf|Kasaoka
Asakura|JP|Amagi~0HfgIfgJfgKfgLfgh|Ogōri
Atyrau|KZ|Balykshi
Auckland|NZ|North Shore;Manukau City;Mangere;Avondale;Takanini;Mangere East;Papatoetoe;Otahuhu;Manurewa;Otara;New Lynn;Epsom;Mount Eden;Titirangi;Remuera;Massey East;Te Atatu Peninsula;Te Atatu South;Lincoln;Henderson;Massey
Austin|US|Jollyville~Id;University of Texas
Avon|US|Avon Center~FiJi0Jj|Avon Lake
Azumino|JP|Toyoshina~FjGkHlmIm;Hotaka
Ağrı|TR|Fırat
Bacolod City|PH|Sumag~0EjkFijkGhijk1Fl|Bago City;Murcia
Badalona|ES|Llefià~0Ih|Santa Coloma de Gramenet
Baghdad|IQ|Sadr City
Baku|AZ|Zabrat;Qaraçuxur;Sabunçu;Lokbatan;Yeni Suraxanı;Bilajari;Amirdzhan;Bakıxanov
Balashikha|RU|Zheleznodorozhnyy~0Ehi;Zarya|Lyubertsy
Baltimore|US|Frankford@39.33
Bamako|ML|Kalaban-Koro;Kabala
Bandō|JP|Iwai~EfiFi0Ij|Jōsō
Bangkok|TH|Ban Khlong Bang Bon~Fe0FfgGfg;Yan Nawa;Thon Buri;Taling Chan~Jgh;Samphanthawong;Rat Burana;Pom Prap Sattru Phai;Phra Khanong~Gg1EgFg;Phasi Charoen;Nong Khaem~GfgHefgIgJeKefLef2IeJfgKg3If;Nong Chok~Mhij4CjkDkl;Makkasan;Khlong San;Dusit;Chong Nonsi~FijGijHi;Ban Tha Kham;Ban Samae Dam~CfghiDfghiEfghiFfghiGefghHefghIefg;Ban Khlong Prawet;Ban Khlong Bang Ramat~Jgh;Bang Rak;Bangkok Yai;Bangkok Noi;Bang Khun Thian;Bang Khlo;Bang Kapi;Bang Phlat~Igh;Bang Na~EiFgGfg;Ban Bang Bamru;Din Daeng;Bang Sue~Jh;Khlong Toei~FhGg;Lat Krabang~4HmIm;Bang Khae;Bang Kho Laem;Bueng Kum;Chatuchak;Chom Thong;Huai Khwang;Khan Na Yao;Lak Si~If5GfHfJfgKg;Lat Phrao;Pathum Wan;Phaya Thai;Ratchathewi;Sai Mai~IjklJklKk6IiJghijKghijLk7Kf;Saphan Sung;Sathon;Suan Luang;Thawi Watthana~FeGcdHcdIghijJij8IfJefghKefghiLdefghMf;Thung Khru~HijIi1Gi;Wang Thonglang;Watthana;Ban Khlong Bang Phran;Ban Lak Song;Khwaeng Bang Khae;Bang Bon;Phra Nakhon;Sathorn;Bangkok Riverside;Huamak;Latkrabang;Sam Sen Nai;Inner Huai Khwang;Khetsamsenok;Chorakhe Bua;Chan Kasem;Khwaeng Bang Plat~Ih;Khlong Sam Wa~Kghi;Bang Bon Nuea~DfFeGefgHefIef0EefgFfgh;Bangbontai~0Gg;Khlong Chan;Bang Khae Nuea;Bang Phai;Tha Raeng;Anusawari;Bang Kho Laem subdistrict;Bang Yi Khan;Bang Sue subdistrict;Wong Sawang~GghIhi9HhIg;Ban Chang Lo;Bang Khun Si;Arun Amarin;Wat Tha Phra;Khlong Kum;Lat Yao@13.85~HfIg5Jg;Sena Nikhom;Chomphon;Chatuchak subdistrict~Ig|Samut Sakhon;Phra Pradaeng;Sam Phran;Krathum Baen;Chachoengsao;Pak Kret;Ban Lam Luk Ka;Pathum Thani;Bang Kruai;Mueang Nonthaburi
Baotou|CN|Donghe~LklMj;Hondlon;Qingshan
Barcelona|ES|Sants~Gg;Sant Andreu;La Sagrera;Sant Pere, Santa Caterina i La Ribera;Horta~Hg0Igh;Gràcia;el Raval;el Clot;la Barceloneta;Nou Barris;Eixample;Les Corts;Sarrià-Sant Gervasi;Horta-Guinardó;Sants-Montjuïc;Sant Martí~Hi;Ciutat Vella;Barri Gòtic;Poble Sec;Hostafrancs;La Bordeta~Hg;La Bonanova~Jh;Las Tres Torres;el Poblenou;El Carmel;Fort Pienc;Dreta de l'Eixample;Vallcarca~Ig;Sagrada Família;Sant Martí de Provençals;Sarrià~Jgh1Hg2Jf;l'Antiga Esquerra de l'Eixample;el Baix Guinardó;la Prosperitat;el Putxet i el Farró;Provenals del Poblenou~Hi;Sant Antoni;la Vila de Gràcia;la Nova Esquerra de l'Eixample;Porta;Sants - Badal~Gh;la Maternitat i Sant Ramon~Gh3Hg1Ig;Sant Gervasi - Galvany;el Camp d'en Grassot i Gràcia Nova;la Marina de Port~EhHg4Gg;Vilapicina i la Torre Llobeta;el Camp de l'Arpa del Clot;Navas;la Guineueta;les Roquetes~Ih0HgIg;la Verneda i la Pau~Hi;el Turó de la Peira;el Besòs i el Maresme~Hh;el Guinardó;Barri de Sant Andreu;Barri de les Corts|Cerdanyola del Vallès;Sant Just Desvern;Sant Cugat del Vallès;Esplugues de Llobregat;L'Hospitalet de Llobregat
Bargny|SN|Bargny Guèdj~HjIi;Bargny Ngoude~IgJh
Bari|IT|Carbonara di Bari~Gi;San Paolo~Ggh0GfHf|Bitonto
Barnaul|RU|Novosilikatnyy
Bartlett|US|Ellendale~0Fi|Memphis
Basildon|GB|Pitsea
Basrah|IQ|Al Hārithah
Beibei|CN|Dongyang@29.83~0Kh;Longfeng@29.82|Hechuan
Beijing|CN|Tongzhou~0HmImJmKlm;Daxing@39.74~1HdIdJdKcd|Sanhe;Fangshan
Beirut|LB|Ra’s Bayrūt
Bel Air South|US|North Bel Air
Belgrade|RS|Zemun;Novi Beograd
Ben Arous|TN|Boumhel El Bassatine
Benalmádena|ES|Arroyo de la Miel~IhJh0Jg|Alhaurín de la Torre
Bengaluru|IN|Yelahanka;koppana Agrahara;Electronic City Phase I
Bergen|NO|Nesttun;Åsane;Ytrebygda
Berlin|DE|Zehlendorf;Wittenau;Wilmersdorf;Wilhelmstadt;Westend;Weißensee;Wedding;Tempelhof;Tegel;Steglitz;Staaken~Ig;Schöneberg;Schmargendorf;Rummelsburg;Rudow;Reinickendorf;Prenzlauer Berg;Pankow;Oberschöneweide;Niederschönhausen;Neukölln;Moabit;Marzahn~Lh;Märkisches Viertel;Marienfelde;Mariendorf;Mahlsdorf;Lichterfelde;Lichtenrade~Fgh;Lichtenberg;Lankwitz;Kreuzberg;Köpenick;Berlin Köpenick;Kladow~GfHdefIcdf0Jcg;Kaulsdorf;Karow~HkKf1JfKg;Karlshorst;Johannisthal;Hermsdorf;Hellersdorf;Heiligensee~GfHfIg2Ih;Heerstraße;Haselhorst;Hakenfelde~Jg;Gesundbrunnen;Frohnau~Ih2HgIg;Friedrichshain;Friedrichshagen~Dk;Friedrichsfelde;Friedenau;Dahlem;Charlottenburg;Buckow;Französisch Buchholz~1KhLh;Britz;Biesdorf;Baumschulenweg;Altglienicke;Adlershof;Gropiusstadt;Charlottenburg-Nord;Mitte;Spandau;Treptow;Falkenhagener Feld~HgIg;Neu-Hohenschönhausen~Kj;Alt-Hohenschönhausen;Fennpfuhl|Potsdam;Wandlitz;Hohen Neuendorf
Bhopal|IN|Kolar
Bhātpāra|IN|Shyamnagar
Bilbao|ES|Santutxu
Bilāspur|IN|Lingiādīh;Tifrā
Birmingham|GB|Aston;Acocks Green~GhiHijkIjkJj;Bartley Green~Egh0EijFfGfg1IgJg;Washwood Heath~2GjHj|Bromsgrove;Dudley;Solihull
Bissau|GW|Reino de Bandim;Quelele;Plaque;Contumo;Bairro Militar;Belem;Luanda;Missira;Sintra-Nema;Santa-Luzia
Blantyre|GB|High Blantyre
Bochum|DE|Bochum-Werne~Hi0IhJh;Wattenscheid~IgJh1EfgFfgGfHf2Ji;Querenburg~GiHi3EiFhi;Langendreer~FghGghHijIi0Ij;Harpen~0HiIi2Jh|Dortmund;Essen;Herne;Witten
Bogotá|CO|Kennedy
Bohumín|CZ|Starý Bohumín~Ff
Bonn|DE|Bonn Hardtberg~GfHf0Ff1Fg|Rheinbach;Alfter
Boston|US|Allston~GgIhJg0Ig;Ashmont~GhHjIj1Gi;Back Bay~Ih;Brighton@42.35~Ih2GgHg3Gi0Ii;Charlestown~Ii0Hg4Ih;Dorchester~Hj;East Boston~Ih;Hyde Park@42.26~FgiGi5Egh1FhGh;Jamaica Plain~3Hg;Mattapan~GhHhi;Orient Heights~GhHi6Ihi;Roslindale;Roxbury Crossing;South Boston~Fij;West Roxbury~Gf2If;Fenway/Kenmore~Gg;Mission Hill~Hh|Cambridge;Milton;Newton;Brookline;Everett;Canton;Revere
Brasília|BR|Núcleo Bandeirante~FgGgiHg0FhGhIgJg;Guará@-15.81~0Fg;Taguatinga~Gf1Gg;Vicente Pires~Gi2KeLe;Sudoeste/Octagonal;Lago Sul~EiFi3DhiEh;Lago Norte~Kh4Jj;Setor Complementar de Indústria e Abastecimento;Cruzeiro@-15.79;Plano Piloto|Park Way;Samambaia;Brazlândia;Jardim Botânico;Sobradinho
Bratislava|SK|Vrakuňa~IklJjklKk0Kj;Staré Mesto;Podunajské Biskupice~ElGkHklmIkl;Petržalka;Karlova Ves;Dúbravka;Devínska Nová Ves~MfghiNghi1Mj;Dlhé diely|Senec;Malacky
Breda|NL|Hoge Vucht~Kh
Bremen|DE|Vegesack~IijJhiKj0Eg;Burglesum~IgKg1Hk2Kh|Ganderkesee;Lilienthal;Osterholz-Scharmbeck
Brentwood|US|Brentwood Estates~0GlHl|Nashville
Brisbane|AU|Eight Mile Plains;Coorparoo;Capalaba~Bi;Albany Creek;Springfield Lakes~BhiCefghijkDghijklEghijklmFijklmGijklHijkIij;Bracken Ridge;Kallangur~Ii;The Gap;Carindale;Redbank Plains;Alexandra Hills;Calamvale~CghiDghiEghiFghi;Forest Lake~DijEhijFghijGfgh;Sunnybank Hills
Brno|CZ|Židenice;Žabovřesky;Líšeň;Královo Pole;Bystrc;Brno střed
Brownsburg|US|Fairfield Heights~Fhi
Brugge|BE|Sint-Kruis;Sint-Andries;Assebroek~FiGgh
Brussels|BE|Woluwe-Saint-Lambert~Ih;Watermael-Boitsfort;Uccle~Gg0Hf;Schaerbeek~Jg1Jh;Saint-Josse-ten-Noode;Saint-Gilles;Molenbeek-Saint-Jean;Koekelberg;Jette~2Jh;Ixelles;Ganshoren~3Ig;Forest~0GgHf;Evere~Hi1Jg;Etterbeek;Berchem-Sainte-Agathe~Hg3IfghJg;Auderghem~Hi4Gj;Anderlecht~0Gf|Sint-Pieters-Leeuw;Vilvoorde;Grimbergen;Asse;Overijse
Bucharest|RO|Sector 1~IkJk;Sector 2~Jh;Sector 3;Sector 4~Hi;Sector 5;Sector 6
Budapest|HU|Zugló;Újpest;Sashalom;Rákosszentmihály;Rákospalota~Hj;Rákoskeresztúr~Ggh;Pestlőrinc~HjIi0GiHiIh;Pesterzsébet;Pest;Óbuda;Naphegy;Mátyásföld;Lágymányos;Kőbánya;Kispest;Kelenföld;Ferencváros;Erzsébetváros;Budafok;Buda;Békásmegyer;Angyalföld;Újpalota~Ji;Budapest V. kerület;Budapest XII. kerület;Budapest XI. kerület;Budapest VIII. kerület;Budapest VI. kerület;Budapest XIII. kerület;Budapest IV. kerület;Budapest XV. kerület;Budapest XVI. kerület;Budapest XIX. kerület;Budapest XVIII. kerület;Budapest XXIII. kerület~1Gg;Budapest XXII. kerület;Budapest XXI. kerület;Budapest XX. kerület;Budapest XVII. kerület;Budapest III. kerület;Budapest II. kerület;Budapest I. kerület;Józsefváros;Csepel-Királyerdő~1FghGh;Csepel-Csillagtelep~Ffg1FhGi;Középső-Ferencváros;Óhegy;Újlipótváros;Alsórákos;Káposztásmegyer~GjIh2Hi3Ii|Vecsés;Szigetszentmiklós;Fót;Dunakeszi
Buenos Aires|AR|Villa Ortúzar;Villa Lugano;Retiro;Palermo;Colegiales;Boedo;Belgrano;Barracas;Balvanera;Villa Santa Rita
Burgos|ES|Gamonal
Burnaby|CA|Metrotown~0Hg;Edmonds~GhHi1Fg;Lougheed~Gh2HhIh;Maywood~1DghEghFg0GgHg|Vancouver;Richmond;Coquitlam
Bursa|TR|Nilüfer~Mi0LghMh|Mudanya
Busan|KR|Gijang
Bydgoszcz|PL|Fordon
Büyükçekmece|TR|Tepecik~KefMh0Nj;Mimarsinan|Istanbul
Bāghestān|IR|Sa‘īdābād~0GkHklIjkJghiKgh|Tehran
Cabo San Lucas|MX|Colonia del Sol
Caboolture|AU|Morayfield
Cabuyao|PH|Mamatid~FefGefghiHijkIk0Hl1IlmJklmKlmLl|Los Baños;Binangonan
Cagayan de Oro|PH|Bugo~CjDk0DjEjklFjklGjkl;Balulang|Manolo Fortich
Cairo|EG|Heliopolis;Madīnat an Naşr;Ḩadā’iq al Qubbah;Būlāq Abū al ‘Ilā
Calgary|CA|Coventry Hills;Edgemont;Evergreen;McKenzie Towne;Panorama Hills;Saddle Ridge;Taradale;Tuscany;Evanston;Cranston;Auburn Bay;Beltline;Centre City
Caloocan|PH|Bagong Barrio~GiIgh0FhiHi;Bagong Silang~HijIghijkl0FiGk1Gf2Hf3Hk4Hl|Quezon City;Meycauayan;Marilao;San Jose del Monte;Rodriguez
Cambridge|CA|Hespeler;Christopher-Champlain;Fiddlesticks
Campinas|BR|Souzas~EhijFhi0DkEkl|Valinhos
Candelaria|PH|Malabanban Norte~Kj0HjIjJj|Sariaya
Cape Town|ZA|Muizenberg;Lansdowne;Athlone;Rondebosch;Retreat
Caracas|VE|Petare;Los Dos Caminos;Chacao;Caucagüito;Baruta;El Cafetal;La Dolorita
Carrara|IT|Marina di Carrara~Gj
Cartagena|ES|Barrio de Peral;Atamaría~GfHf
Cascais|PT|Monte Estoril
Casoria|IT|Arpino~Gi0Gh1Hi|Naples;Casalnuovo di Napoli
Castelló de la Plana|ES|El Grao~Ff
Cebu City|PH|Apas~GiHj0Hi|Mandaue City
Centennial|US|Castlewood~Jg;Southglenn~0Hg|Littleton
Central Coast|AU|Umina Beach~Dh0DdeEcdeFcd|Hornsby
Chahārbāgh|IR|Malekābād~0Fj|Karaj
Chandigarh|IN|Mani Mājra~HijIijk0Jij|Panchkula
Changsha|CN|Leifeng
Changshou|CN|Yanjia~Fd;Duzhou;Jiangnan~0DghEhiFj|Fuling
Charleroi|BE|Montignies-sur-Sambre~Gi0Hi;Marcinelle;Marchienne-au-Pont;Jumet~1Khi;Gilly~0HiIi2Ji|Châtelet;Pont-à-Celles;Fleurus
Chattanooga|US|East Brainerd~Hf
Chennai|IN|Tiruvottiyūr;Saint Thomas Mount;Manali;Kattivākkam;Chetput@13.07;Ambattur;Alandur;Madhavaram;Maduraivayal;Porur;Mugalivakkam;Virugambakkam;Madipakkam~Hg;Ullagaram;Perungudi;Kotivakkam;Kullattūr~0Ig;Nalambūr;Nerkunram;Sholinganallur;Neelankarai;Injambakkam;Palavakkam;Valasaravakkam;Maduravoyal~1Hg;Meenambakkam~Gh;Pallikaranai;Jalladiampet;Mathur;Puzhal;Ramapuram|Pallāvaram;Poonamalle
Chernihiv|UA|Masany;Desnyanskyi;Novozavodskyi
Chernivtsi|UA|Pivdennyi Masyv
Chiba|JP|Makuhari~CefEdHf0CdDdFd1FeGdeHe|Urayasu;Narashino
Chicago|US|Albany Park;Ashburn@41.75~Hf0Gg;Avondale@41.94;Belmont Cragin;Bridgeport@41.84;Brighton Park;Chatham;Chicago Lawn;Douglas@41.83;East Garfield Park;Edgewater@41.98;Englewood@41.78;Gage Park;Grand Boulevard;Hyde Park@41.79;Irving Park;Kenwood;Lincoln Park@41.92;Lincoln Square;Logan Square;Lower West Side;McKinley Park;Morgan Park~Gg;Mount Greenwood~0Hg;Near North Side;Near South Side;New City@41.81;North Center;North Lawndale;Portage Park;Rogers Park~Ig;South Chicago~1Ej;South Lawndale;South Shore;Uptown;West Elsdon;West Englewood;West Garfield Park;West Lawn;West Ridge;West Town;Woodlawn@41.78;Chicago Loop;Greater Grand Crossing;Auburn Gresham|Oak Lawn;Hammond
Chieti|IT|Chieti Scalo~Lg0Lf|Pescara
Chikusei|JP|Shimodate~Hk
Chilliwack|CA|Vedder Crossing~0FbGbHb;Chilliwack-Downtown|Abbotsford
Chisinau|MD|Rîşcani;Ciocana;Buiucani~Hg;Sectorul Botanica~FhGh;Centru
Cholula|MX|Santiago Momoxpan~0FiGijHij|Puebla
Chongqing|CN|Yudong;Yuanyang@29.67;Shuitu~Hf;Jiangbei;Caijiagang~0IefJf;Banan;Huimin@29.46;Tongjiaxi;Lijia;Shuangfengqiao;Huixing;Cuiyun;Jieshi@29.39;Shuanglonghu|Beibei
Ciudad Benito Juárez|MX|Jardines de la Silla~HfghIfghJghiKhiLh0BhCefghDdefgEdefFdefGe1Bi2Li|Monterrey;Cadereyta Jiménez;Guadalupe
Cleveland|US|Collinwood~Gh0Gj1Hj;Glenville@41.53;Hough;Detroit-Shoreway;Clark-Fulton|South Euclid;Euclid
Coatzacoalcos|MX|Fraccionamiento Ciudad Olmeca~Dgh0DfijkEghiFgh|Cosoleacaque
Coimbatore|IN|Tudiyalūr;Singānallūr;Irugūr;Vadavalli;Vilankurichi;Vīrakeralam;Idaiyarpālaiyam;Chinnavādampatti;Vellakkinar;Srvanampatti;Kālappatti;Kurichchi;Kuniyamuttūr;Rāmachettipālaiyam
Coimbra|PT|São Martinho do Bispo;Santo António dos Olivais
Conakry|GN|Dixinn;Camayenne
Copenhagen|DK|Vanløse~GgiHgi;Valby~Hh;Indre By
Coquitlam|CA|Cariboo;Maillardville~GiHg0Gh;Westwood Plateau~Hg1In2KdLdeMe;Central Coquitlam~Ig;Coquitlam Town Centre~Gi;Coquitlam West~HgIgi3IhJgh|Surrey;Pitt Meadows;North Vancouver;Port Moody
Cork|IE|Douglas~EfGl;Ballincollig~Ejk
Courbevoie|FR|La Defense~0HgIg1Hh|Nanterre;Puteaux
Cusco|PE|Wanchaq;Santiago
Cutler Bay|US|Cutler Ridge
Cần Thơ|VN|Cái Răng;Bình Thủy
Da Nang|VN|An Hải;Thanh Khê;Cẩm Lệ~0Gef;Sơn Trà;Hòa Cường~HcIc0FcdefgGcde|Bà Nà
Daisen|JP|Ōmagari
Dakar|SN|Yoff;Le Plateau
Dalian|CN|Dalianwan~ElmFlmGlmnHklmnIjklmnJijkl
Daqing|CN|Fendou;Longfeng@46.53
Dar es Salaam|TZ|Magomeni
Darmstadt|DE|Arheilgen~GgHgIg0Jf|Weiterstadt
Dartmouth|CA|Woodlawn~FiIjJijKj0KiLgijMgijNhi|Halifax
Date|JP|Yanagawamachi-saiwaichō~KhLefghi;Hobaramachi~DhEg
Dazu|CN|Longgang@29.70
Delhi|IN|Samālka;Narela~0Hd1KdLf;Nāngloi Jāt;Najafgarh;Karol Bāgh;Dera Māndi~Ei;Delhi Cantonment;Chhatarpur@28.50;Bawāna~HcJeKfLf2Gc0Kg;Alīpur;Jharoda Kalān~EcFcdGcdHdef;Roshanpura;Dīndārpur;Pehlādpur Bāngar;Siraspur;Kādīpur;Libāspur;Burāri;Karāla;Auhammadpur Mājri;Rāni Khera;Begampur;Pūth Kalān;Kamaruddinnagar;Mūndka;Bakarwāla;Nilithi;Bāprola;Hashtsāl;Rijokri~FfgGf;Kāpas Herd~EhFghGe;Malakpur Kohi Rangpur;Kirāri Sulemānnagar;Sāhibābād Daulotpur;Mukandpur;Bhālswa Jahangirpur;Murādābād Pahāri;Deoli@28.50;Tighri;Saiyad-ul-ajaib;Sādatpur Gujran;Jharoda Mazra Burāri;Karāwalnagar;Mustafābād;Jīwanpur;Gokalpur;Mandoli~FkGl3FjGkHlIlJm;Bābarpur;Jāfarābād@28.68;Chilla Soroda Bāngar~FhGi;Dalūpura~GhHi;Ali~IjJij;Molārband;Jaitpur~Jijkl4GklmHjklmIijklm;Kondli~GiHi;Gharroli~GhijHhiJjKi4GkHjk3Ji;Mīthepur;Tikri Kalān;Nangli Sakrawat;Rohini;Sultan Pur;Neb Sarai;Kusum Pur;Bhati~ChiDhiEhijFghijGijHjIj5CgDgEg;Mir Pur Turk;Raja Pur Khurd;Dayal Pur;Shafi Pur Ranhola;Aya Nagar~GefHef6Fe;Gharonda Neemka Bangar;Kamal Pur Majra Burari;Nithari;Taj Pul;Ziauddin Pur;Pul Pehlad;Khajoori Khas;Sultan Pur Majra|Kharkhauda;Sonīpat;Bahadurgarh;Ghāziābād;Noida;Faridabad;Gurugram
Delta|CA|North Delta~Ig0GdeHef1GiHi;Tsawwassen~1Hm;Ladner~IfJgh|Richmond;Surrey
Derby|GB|Sinfin
Dhaka|BD|Ramna Maidan;Mātuail;Kafrul;Dukuria;Bhatara;Dhanmondi;Pallabi;Azimpur;Demra~FjGij0FikGk;Paltan;Mirpur Model Thana;Gulshan;Motijheel|Narayanganj
Dhanbad|IN|Pāthardih;Kātrās;Jāmadoba
Dharmapuri|IN|Lakkanahalli
Diourbel|SN|Tiébo
Dnipro|UA|Ihren~HnImJmnKlmLl;Nyzhnodniprovsk
Doha|QA|Al ‘Unayzah;Nu‘ayjah;Madīnat Khalīfah;As Sulţah al Jadīdah;Al Manşūrah;An Najmah;Al Hilāl al Gharbīyah;Al Hilāl ash Sharqīyah;Al Ghānim;As Sadd;Umm Lakhbā;Farīj Kulayb;Al Maţār al ‘Atīq;Ath Thumāmah Sab‘ah wa Arba‘ūn;Ath Thumāmah Sittah wa Arba‘ūn;Ath Thumāmah Khamsūn
Domodedovo|RU|Vostryakovo@55.40~Dd
Donetsk|UA|Voznesenskyi;Trudivskyi;Bohodukhivskyi;Yuzivskyi;Kalynivskyi~HjIj;Kyivskyi@48.05~0Ij;Rutchenkivskyi;Bosse;Oleksandrivskyi;Chumakivskyi;Tekstylnyk;Smolyanskyi;Hladkivka~HiIi;Azotne|Makiyivka
Donskoy|RU|Severo-Zadonsk~GfHfgIefghJefghKefghiLdefghiMefghi0HiIijklJijklmKjklmLjklMjk|Novomoskovsk
Dortmund|DE|Wickede~GiJhi0GjHjIij;Scharnhorst~IjJgh1Ji;Lütgendortmund~GhJh;Huckarde;Hörde;Eving~Ji1Jg;Dorstfeld;Brackel;Aplerbeck~Ghij2Hj|Unna;Lünen;Holzwickede
Dresden|DE|Loschwitz;Löbtau;Leuben;Klotzsche~0IfgJfgKfgLfghMgh;Gorbitz~Gfg0IcdJe;Blasewitz;Äußere Neustadt|Meissen
Dubai|AE|Warīsān;Umm Suqaym;Ar Rāshidīyah;Jumayrā;Dayrah;Abū Hayl;As Saţwah;Al Waheda~Ij;Al Karama;Al Wasl;The Palm Jumeirah;Bur Dubai;Mirdif;Hawr al ‘Anz;Mankhūl;Nāyf;Al Murar al Qadīm;Al Warqaa;International City;Dubai Marina;Dubai Internet City;Al Safa;Dubai Festival City;Dubai International Financial Centre;Dubai Investments Park;Jebel Ali;Al Bada'a;Al Muteena;Al Mizhar First~IjkJhijkKjk0HmnIlmJlmKlm;Dubai Silicon Oasis;Al Furjan;Business Bay;Al Qusais 1~Jh|Sharjah
Dublin|IE|Finglas;Templeogue;Donaghmede;South Dublin
Duisburg|DE|Rheinhausen~If0Dhi1Ge;Meiderich~Kj;Hochfeld~Fk2Ek|Düsseldorf;Krefeld;Mülheim
Dunkirk|FR|Saint-Pol-sur-Mer~GgiIf
Durban|ZA|Ntuzuma;Folweni
Duyun|CN|Xiaoweizhai
Düsseldorf|DE|Wersten~EghiGf0EfFf1Fi;Düsseldorf-Pempelfort|Neuss;Dormagen
East Honolulu|US|Hawai‘i Kai
East Jerusalem|PS|Shu‘fāţ;Bayt Ḩanīnā;Old City
Echizen|JP|Takefu~Jg
Edmonton|CA|Wîhkwêntôwin
Eindhoven|NL|Tongelre~Jh0Hi|Nuenen
El Pueblito|MX|Venceremos~GijHhijIghi;San José de los Olvera~IhJgKf
El Salto|MX|Las Pintas de Arriba~Kf0FghGf1GgHefgIefghijJdefghi2Kg;San José del Quince~0DfgEfghFfghiGfghHfg1Jij3Jk|Tlajomulco de Zúñiga;Tlaquepaque;Guadalajara;Tonalá
Elazığ|TR|Sursuru
Elk Grove|US|Laguna~0IhJefgh|Sacramento
Erfurt|DE|Krämpfervorstadt
Erode|IN|Brāhmana Periya Agrahāram;Vīrappanchathiram;Kāsipālaiyam;Sūrampatti
Espoo|FI|Matinkylä~DjEj;Leppävaara;Olari;Espoonlahti~BfghCfghDfgEefgFefGeHeId
Exeter|GB|Heavitree
Fes|MA|New Fes;Fès al Bali
Feteşti|RO|Fetești-Gară
Fier|AL|Fier-Çifçi
Florence|IT|Campo di Marte~Lh
Florianópolis|BR|Ribeirão da Ilha;Trindade@-27.59~0Le|São José
Foshan|CN|Shiwan@23.00;Daliang~KijLi0HklmIjklJk;Nanhai~1Hn|Guangzhou;Panyu
Frankfurt am Main|DE|Gallus;Niederrad~0Fh|Neu-Isenburg
Fredericton|CA|Fredericton Northside
Freetown|SL|Goderich
Frisco|US|The Trails of Frisco~HgIgJgKg0Lh|Prosper
Fuefuki|JP|Isawa~GfIgJgiKg0KhLh|Yamanashi
Fujimino|JP|Ōi~GghHe0Ge1Gf2Hf3Ij;Kamifukuoka~Hf0GeHe2Gf3Hj|Sayama;Tokorozawa;Kawagoe;Saitama
Fukuyama|JP|Shin’ichi~GfHg0DfEef;Kannabechō-yahiro~HijIhiJghKg1Gj|Onomichi;Kasaoka
Fuling|CN|Lizhi
Funchal|PT|São Martinho;Santo António~IfJf
Furano|JP|Shimo-furano
Fylí|GR|Áno Liósia
Gateshead|GB|Felling
Gatineau|CA|Templeton-Est~EhFghGfi0Hj;Aylmer~EfghFefghiGdefijHcdjIcdJc;Hull~FfgGghHi|Ottawa
Gdańsk|PL|Wrzeszcz;Osowa~HjKgh0HiIhiJghiKfLg;Chełm@54.34;Piecki-Migowo;Przymorze Wielkie~Ih0KjklLl;Środmieście;Ujeścisko-Łostowice~Ef;Wrzeszcz Dolny;Wrzeszcz Górny;Orunia Górna-Gdańsk Południe|Gdynia
Geelong|AU|Corio~Ji;Highton
Gelsenkirchen|DE|Buer~Gg0Ji1Kh|Herten;Marl
Gent|BE|Wondelgem~Ig;Sint-Amandsberg;Mariakerke~FdIgh0GdHd;Gentbrugge~1GiHi|Deinze;Destelbergen
Geoje|KR|Sinhyeon
George Town|MY|Relau~0GhHhi;Kampung Sungai Glugur;Jelutong;Ayer Itam;Glugor;Paya Terubong|Bayan Lepas
Gera|DE|Lusan~BiCijk0BfghCefgDdlEm|Greiz
Getxo|ES|Algorta
Gijón|ES|Natahoyo
Gold Coast|AU|Upper Coomera;Surfers Paradise;Southport;Palm Beach;Nerang;Helensvale;Labrador;Pacific Pines;Robina
Gosen|JP|Muramatsu~CfgDefEefFe
Gothenburg|SE|Västra Frölunda~BhFjGjHi0Bg;Björlanda~JcdefghKdefghiLdefghijMefghNg;Majorna|Kungsbacka
Gotō|JP|Fukuechō
Gqeberha|ZA|New Brighton
Granadilla de Abona|ES|San Isidro@28.08~EeFe
Graz|AT|Wetzelsdorf;Straßgang;Sankt Peter@47.05;Eggenberg;Jakomini;Lend;Geidorf;Sankt Leonhard;Andritz;Gries
Groningen|NL|Korrewegwijk
Guadalupe|CR|Calle Blancos~0Gg|San José
Guangzhou|CN|Dasha~BiCghijkDdefghijkEefghijFin0HnIn|Zengcheng
Guarulhos|BR|Jardim Presidente Dutra~GjMe0Hk1MfNg;Vila Galvão~HgKe2IfgJfgKfghLgh|Itaquaquecetuba;Mairiporã;São Paulo
Gujranwala|PK|Ladhewala Waraich
Guye|CN|Tangjiazhuang~0KiLijMj|Tangshan
Guédiawaye|SN|N’diareme limamoulaye
Gwalior|IN|Morār
Gwangyang|KR|Kwangyang~0Cgh|Yeosu
Haikou|CN|Xiuying;Qiongshan
Haiphong|VN|Kiến An@20.81;Đố Sơn
Hakusan|JP|Tsurugi-asahimachi~EefFeHdJmKl0DlEklmFjklmGjklmHijklmnIijklmJijklKjk1Ge|Kanazawa;Komatsu
Halifax|CA|Armdale;Cole Harbour~Gg;Downtown Halifax~HjIij;Halifax South End~Ij;Halifax West End~Jh;Clayton Park West
Halle (Saale)|DE|Halle-Neustadt
Halton Hills|CA|Georgetown~GlIkJkKk0LjMj|Caledon
Hamamatsu|JP|Hamakita~Fj0FkGkHkIkJkKk1HlIl|Iwata;Fukuroi
Hamburg|DE|Winterhude;Wilhelmsburg~Ej;Volksdorf~GiHhiIh;Stellingen;Steilshoop;Langenhorn~GfgHfgIhi;Schnelsen~Ji0Ii;Sasel;Rotherbaum;Rissen~HgIg1Jh;Rahlstedt;Poppenbüttel~Jg;Ottensen;Othmarschen;Osdorf;Niendorf;Neugraben-Fischbek~FghGghHg2Eg;Lurup;Hummelsbüttel;Horn;Hausbruch;Harvestehude;Harburg~FijkGjk;Hamm@53.55;Wandsbek;Marienthal;Hamburg-Mitte;Eimsbüttel;Altona;Eppendorf;Eißendorf~Fh;Eilbek;Billstedt;Bahrenfeld;Alsterdorf;St. Pauli;Eidelstedt;Bergedorf;Barmbek-Nord;Barmbek-Süd;Farmsen-Berne;Hamburg-Nord;Altona-Altstadt;Altona-Nord;Dulsberg;Hoheluft-Ost|Norderstedt;Pinneberg;Neu Wulmstorf
Hamhŭng|KP|Hŭngnam
Hamilton|CA|Stoney Creek;Waterdown~GijHijIjJijKhijLijk0LghMfghijk;Ancaster|Burlington
Hamilton|GB|Meikle Earnock
Hamilton|NZ|Hamilton East
Hannover|DE|Misburg~FjGj;Linden-Nord~HfIf;Linden;Bothfeld;Bemerode~Ik0FjGjHjk;Südstadt;Nordstadt~1If;Misburg-Nord~FjGjHj2Ijk|Sehnde;Seelze;Lehrte
Hanoi|VN|Yên Phụ;Vĩnh Tuy;Trung Phụng;Long Bien;Thượng Cát;Thanh Liệt;Tây Tựu;Tây Hồ;Phú Đô;Nghĩa Đô;Mai Dịch;Liễu Giai;Hoang Cau;Hà Đông;Dịch Vọng;Dại Mỗ;Cổ Lóa~0IkJkKkLkMk;Bạch Mai;Ba Dinh;Cầu Diễn;Trâu Quỳ;Cầu Giấy;Thanh Xuân;Đống Đa;Hoàn Kiếm;Hai Bà Trưng;Tây Mỗ;Gia Lâm;Cửa Nam;Ô Chợ Dừa;Láng Thượng;Bắc Từ Liêm;Vinhomes Ocean Park~0Ikl;Vinhomes Smart City;Vinhomes Times City;Vinhomes Royal City;Yên Hòa;Linh Đàm;Bồ Đề;Yên Nghĩa;Dương Nội;Định Công;Đông Ngạc;Giảng Võ;Hoàng Liệt;Khương Đình;Kiến Hưng;Lĩnh Nam;Phúc Lợi;Phú Thương;Tương Mai|Bắc Ninh
Harare|ZW|Mount Hampden
Harbin|CN|Hulan
Havana|CU|Víbora Park;Vedado del Cotorro~FjkGjklHm;Vedado;Santiago de las Vegas~Gkl;San Miguel del Padrón;Regla;Naranjito;Marianao;Mantilla;Víbora;Guanabacoa;Fontanar;Cojímar;Cerro;Balcón de la Lisa~Gd;Arroyo Naranjo;Almendares;Alamar;Ciudad Camilo Cienfuegos;Centro Habana;La Habana Vieja;Boyeros;Diez de Octubre;Plaza de la Revolución
Havant|GB|South Hayling~0HfIf1Ii|Portsmouth;Chichester
Hechuan|CN|Yangcheng;Diaoyucheng;Nanjin
Heerlen|NL|Hoensbroek~Ii
Helsinki|FI|Vuosaari~JnKmLl0FlmnGklmnHklmnIklmnJklmKkl;Taka-Töölö;Pitäjänmäki~GgHfgIf;Oulunkylä;Munkkiniemi~GgHgIg;Mellunkylä~IiJhiKjm0JlLk;Lauttasaari~CfFfGfHfIf;Kallio;Kaarela~IhJhij;Herttoniemi;Haaga;Laajasalo;Viikki;Suutarila~HfgiIefghJefgKe;Suurmetsä~HijIhijkJjk0Jl;Vartiokylä;East Helsinki|Sibbo
Hida|JP|Furukawa@36.23~CefDgEiFjkGlm
Higashimatsushima|JP|Yamoto~FjGjHjIjJijKjkLk0Kf1KgiLhijMij|Misato;Ishinomaki
Higashimurayama|JP|Akitsu~0Hi1IghiJi|Kiyose;Tokorozawa
Himeji|JP|Shirahamachō-usazakiminami~EiFiIj
Himi|JP|Himimachi~0FkGlHm|Takaoka
Hioki|JP|Ijūin~BjCjDjEkFkHbl
Hiroshima|JP|Gion
Hitachi-Naka|JP|Katsuta~EgFgHf0EhFhi|Mito
Ho Chi Minh City|VN|Thủ Đức;Tân Bình;Gò Vấp;Chợ Lớn;Bình Thạnh;Quận Bốn;Quận Sáu;Quận Năm;Quận Mười Một;Quận Mười;Quận Ba
Hokuto|JP|Kamiiso~FiJj0Ik|Hakodate
Hollywood|US|West Hollywood@26.02~0Jh|Dania Beach
Homer Glen|US|Goodings Grove~Hi
Hong Kong|HK|Tsuen Wan;Yuen Long San Hui;Yuen Long Kau Hui;Yuen Long;Yeung Uk Tsuen;Yau Tong;Yau Ma Tei;Wong Tai Sin;Wo Che;Wang Tau Hom;Wan Chai;Wah Fu;Tuen Mun San Hui;Tuen Mun;Tsz Wan Shan;Tsing Yi Town;Tsim Sha Tsui;Tseung Kwan O;To Kwa Wan;Tiu Keng Leng;Tin Wan;Tin Shui Wai;Ting Kau;Tai Wo Hau;Tai Wai;Tai Shui Hang;Tai Po;Tai Mei Tuk;Tai Kok Tsui;Siu Lek Yuen;Shuen Wan;Sheung Shui;Shek O;Shek Lei;Shek Kip Mei;Sha Tin Wai;Sha Tin;Sham Tseng;Sham Shui Po;Sau Mau Ping;San Tin@22.37;San Tin@22.50;San Po Kong;Sai Wan Ho;Sai Kung;Pok Fu Lam;Ping Shan;San Tung Chung Hang;Mount Davis;Mong Kok;Mid Levels;Ma Tau Wai;Ma On Shan;Leighton Hill;Lam Tin;Kwun Tong;Kwai Chung;Kowloon Tong;Kowloon City;Kowloon;Kennedy Town;Kam Tin;Hong Lok Yuen;Ho Man Tin;Aberdeen;Ha Tsuen;Hang Hau;Fo Tan;Fanling;Discovery Bay;Chuk Yuen;Cheung Chau;Chek Chue;Victoria;Fortress Hill;Jordan;Wong Chuk Hang;Tai Koo;Tung Chung;Sung Wong Toi;So Uk;City One;Mei Foo;Kadoorie;Kai Tak;The Peak;Lei Tung;Pok Hong;Shui Chuen O;Prince Edward;Discovery Park;Nam Cheong;Olympic;Whampoa;Laguna City;Choi Wan;Sun Tin Wai;Pat Heung;Butterfly;Fairview Park;Shap Pat Heung;South Horizons;LOHAS Park;Braemar Hill;Hok Yuen;Laguna Verde;Wu Kai Sha;Lee On;Kam Ying;Sam Shing;Aldrich Bay;City Garden;Keng Hau;Un Chau Estate;Pak Tin Estate;Shek Kip Mei Estate;Mei Foo Sun Chuen;Hoi Lai Estate;Fu Cheong Estate;So Uk Estate;Siu Sai Wan Estate;Taikoo Shing;Heng Fa Chuen;Yiu Tung Estate;Lei Tung Estate;South Horizons (Estate);Whampoa Garden;Oi Man Estate;Tak Long Estate;Chuk Yuen North Estate;Tung Tau Estate;Choi Hung Estate;Choi Wan Estate (I & II);Lower Wong Tai Sin Estate (I & II);Tsz Ching Estate;Wang Tau Hom Estate;New Territories;Hong Kong Island;Kowloon City Centre;Kowloon West End
Honiara|SB|Nggosi;Kola'a;Vura
Honjō|JP|Kodamachō-kodamaminami~FcdGcdeHdeIe0Hl|Fukaya
Honolulu|US|Kaimukī;Kalihi-Palama;Diamond Head / Kapahulu / Saint Louis Heights;Mō‘ili‘ili;Waikīkī;Manoa;Makiki / Lower Punchbowl / Tantalus;Kalihi Valley;Ala Moana - Kakaʻako;McCully - Moiliili;Nuuanu - Punchbowl;Liliha - Kapalama;Aliamanu / Salt Lakes / Foster Village;Airport
Horlivka|UA|Tsentralno-Miskyi@48.30;Kindrativskyi;Mykytivskyi~0Ke|Kostyantynivka
Hosūr|IN|Mattigiri~Dijk0De1Ie;Jūjūvādi;Mūkondapalli;Avalēpalli|Denkanikota;Anekal
Houston|US|Alief
Huddinge|SE|Trångsund~FijkIijkJij0HiIfghJgh|Stockholm
Huludao|CN|Lianshan
Hulunbuir|CN|Hailar
Hvidovre|DK|Avedøre~Ig0Hg|Brøndbyvester
Hyderabad|IN|Uppal Kalan;Patancheru;Kukatpally;Gaddi Annaram;Lal Bahadur Nagar;Malkajgiri;Quthbullapur;Serilingampalle;Rāmachandrapuran;Rāniganj
Hyesan|KP|Hyesan-dong
Ichikikushikino|JP|Kushikino~CjDjEkLdef
Ichinomiya|JP|Kuroda~Hf0Gf1Ih2Iij|Hashima;Kasamatsu;Kakamigahara
Iga|JP|Ueno-ebisumachi~0Ecd|Nara
Inashiki|JP|Edosaki~HdJdKe0Dk|Narita
Inazawa|JP|Sobue~GfHeJfg0FghGg1HfIfKh2IdeJe3Ki|Aisai;Hashima;Kaizu;Ichinomiya
Independence|US|East Independence~0Dh|Lee's Summit
Indianapolis|US|Broad Ripple
Ingelheim am Rhein|DE|Nieder-Ingelheim~Jh0Gk|Mainz
Ingenio|ES|Carrizal~EhiFhGgJhi
Innsbruck|AT|Wilten;Pradl;Hötting
Ipoh|MY|Lahat~0JcdKc;Bercham;Kampung Manjoi~IbJcKc0KdeLdeMe|Kuala Kangsar
Iquitos|PE|Belen
Irinjālakuda|IN|Porathissery
Irvine|US|Woodbridge@33.68;Westpark;UC Irvine~EgJg0DghEhiFghGgHgIg;El Camino Real~IgJh;Stonegate;Northwood~1Ig|Newport Beach;Tustin
Isa|JP|Ōkuchi-shinohara~InKlLk0Jm|Hitoyoshi
Isesaki|JP|Sakai-nakajima~FiGfIjJj0Fg1Fh2GijkHij|Honjō;Fukaya;Ōta
Isfahan|IR|Rehnān~Hg
Ishioka|JP|Suginami~GlHklIkJjKi0Em1Fm2Lh|Namegata;Omitama;Kasama
Iskandar Puteri|MY|Skudai;Taman Universiti~0JefKdefg;Bukit Indah;Perling~Hj1GiIijJhi;Horizon Hills|Kulai;Johor Bahru
Istanbul|TR|Zeytinburnu;Zekeriya;Yakuplu;Üsküdar;Ümraniye;Tarabya;Şişli;Maltepe;Küçükçekmece;İstinye;Gürpınar~IiJi;Fatih;Esenyurt~IfJfKfLf;Esenler;Eminönü;Beykoz;Bağcılar;Arnavutköy;Merter Keresteciler;Güngören Merter;Ataşehir@40.98;Başakşehir;Beylikdüzü;Bahçelievler;Sultangazi;Sultanbeyli;Sancaktepe;Çubuklu
Isumi|JP|Ōhara~Gcd
Itoshima|JP|Maebaru-chūō~ImJmKlLl0EmFmGmHm|Fukuoka
Ivano-Frankivsk|UA|Pasichna;Knyahynyn
Izumo|JP|Hiratachō~FmnGmnHnImJmKm
Izu|JP|Shuzenji~Jchi0JdfgKef|Numazu
Iğdır|TR|Bağlar Mahallesi
Jammu|IN|Jammu Cantonment
Jamnagar|IN|Bedi
Jeju City|KR|Tallang-dong;Ara-dong;Seodong;Ido-dong;Ora-dong
Jelcz Laskowice|PL|Jelcz~DkEhMi
Jena|DE|Lobeda
Jerusalem|IL|Giv\`at H̱ananya;Qiryat HaYovel~Ig;West Jerusalem
Jiangjin|CN|Degan
Jiawang|CN|Jiawang Zhen~0LlMi|Zaozhuang
Jinzhong|CN|Yuci~KdeLcdMc
Johannesburg|ZA|Sandton;Alexandra;Diepsloot~0IgijkJbcdefghijklKcdefghijklLdefghijkMefghijkNfghi;Ivory Park|Pretoria
Johor Bahru|MY|Kampung Larkin Lama;Kempas~0HghIghiJghi;Kampung Kangkar Teberau;Johor Jaya;Taman Permas Jaya;Setia Tropika~0IgJg;Taman Scientex~1Ll;Bandar Seri Alam|Iskandar Puteri;Kota Tinggi
Jurupa Valley|US|Glen Avon~Jhi0Iij1JeKf;Rubidoux~FfgGhijkHi2GlHjk3IjJj0Jfg4Ji|Fontana;Ontario;Riverside;Colton;Rialto
Kaizhou|CN|Fengle~Ji0Ij;Zhendong~HfIgJg|Houba
Kai|JP|Ryūō~Gg0GhHf1Hj|Minami-Alps;Kofu
Kajang|MY|Kampong Baharu Cheras Batu Sebelas;Kampung Baru Balakong~0EgFg;Bandar Mahkota Cheras;Bandar Tun Hussein Onn|Sepang
Kamisu|JP|Hasaki~FfGfghHfgjIefjklJklmKklmLl0FeGeHdeIdJd|Choshi
Kamloops|CA|Brocklehurst
Kamyanske|UA|Livyi Bereh@48.59
Kanifing|GM|Latri Kunda;Ibo Town;Bakau New Town
Kannur|IN|Pallikunnu~0Hg;Chelora~1HiIgh|Chirakkal;Munderi
Kanpur|IN|Jājmau~FmGmHlmnIklmnJklmKjkLij;Kanpur Cantonment~JklKjLi
Kaohsiung|TW|Fengshan
Karachi|PK|Malir Cantonment;Pakistan Employees Cooperative Housing Society;Karachi University Employees Co-operative Housing Society
Kars|TR|Yenişehir@40.58;Şehitler
Kasama|JP|Tomobe~IkJk0Ed1GjkHkKk|Ishioka;Mito
Kashihara|JP|Kashiwara@34.45~FgiGgHghIg0Fh1Jg|Oyodo;Katsuragi
Katagami|JP|Tennō~GeHeIdeJdeKdeLde0Mef|Oga
Katori|JP|Sawara~CeDdFc0Gc|Narita
Katō|JP|Yashiro~EiFghHe0GeIfJf1Gf|Kasai;Ono
Kaunas|LT|Aleksotas;Dainava (Kaunas);Šilainiai;Eiguliai
Kawaguchi|JP|Hatogaya-honchō~0Ii1JfKg|Sōka;Saitama
Kawasaki|JP|Noborito~Ih0Hi1If2Ig|Tokyo;Inagi;Chōfu
Kazo|JP|Kisai~0He1Ie|Kōnosu;Gyōda
Kağızman|TR|Şahindere
Kelowna|CA|Okanagan Mission~GeHf;Rutland
Kent|US|East Hill-Meridian~0Ig|Renton
Kerch|UA|Arshyntseve
Kharkiv|UA|Saltivka;Zhuravlivka;Pivnichna Saltivka;Oleksiyivka;Kharkiv Tractor Plant Microdistrict~CjkDl;Nova Bavariya;Kholodna Hora;Novi Budynky
Khimki|RU|Skhodnya
Khmelnytskyi|UA|Rakove
Khobar|SA|Thuqbah~FefGefHefIf
Kiel|DE|Elmschenhagen
Kifisiá|GR|Néa Erythraía~KefLefMef0Jf|Acharnés
Kikugawa|JP|Maruobara
Kingston|JM|New Kingston;Half Way Tree
Kinshasa|CD|Masina
Kirishima|JP|Kokubu-matsuki;Hamanoichi~0CfghDefgEfg|Kagoshima
Kirkland|US|Inglewood-Finn Hill~0GeHfg1Ii|Seattle;Bothell
Kita-Akita|JP|Takanosu~KkLkMj
Kitchener|CA|Forest Heights~Jfg;Vanier@43.43~FkGk0Hk|Cambridge
Klagenfurt am Wörthersee|AT|Sankt Peter@46.63;Sankt Martin
Klang|MY|Bandar Bukit Raja;Pandamaran
Kochi|IN|Kakkanad~0Fh1HhiIiJghi2HjIj;Kanayannur|Tripunittura;Kalamassery;Kunnatnād
Komatsu|JP|Nomimachi~DmEmFmLhMf
Konstanz|DE|Petershausen-West
Korolev|RU|Yubileyny~If0Jf|Mytishchi
Kosai|JP|Arai@34.68~DlmElmFlGlHlIlJlKlLl
Kotka|FI|Karhula~GmIlJklKkLkMkNj0Ld|Kouvola
Kouvola|FI|Anjala~CgDghiEfghlFfgklmGlm0DjkEijkFjGg|Kotka
Kozhikode|IN|Beypore~0GiHi;Cheruvannur~0Gh1Hi|Ferokh;Ramanattukara
Kraków|PL|Bieńczyce;Grzegórzki
Kramatorsk|UA|Sotsmisto;Sonyachnyi~Ck
Krasnodar|RU|Pashkovskiy
Krefeld|DE|Uerdingen~EiFjIj0Fk1FlGkl2HkJiKh3Kg;Fischeln~GhHk0FiGijHj;Bockum|Meerbusch;Düsseldorf;Duisburg;Moers
Kremenchuk|UA|Kryukiv;Molodizhne;Rakivka
Kropyvnytskyi|UA|Fortechnyi;Podilskyi
Kryvyy Rih|UA|Terny;Damanskyi
Kuala Lumpur|MY|Setapak~0Ig;Seputeh;Sentul;Kepong~IhJg1Gg0HfgIfgJf;Cheras~HijIi2Gj;Sri Petaling;Bukit Bintang;Taman Petaling;Taman Melati~0HgIghiJhiKhijLijMj;Desa Parkcity~1Ih;Mont Kiara;Taman OUG~Hf;Taman Tun Dr Ismail~Gh;Bangsar~Gf;Wangsa Maju~FiHi;Kuchai Lama;Taman Sri Sinar;Alam Damai~2GghHghIhiJi;Desa Petaling;Bukit Kerinchi~FgGgHg;Titiwangsa;Bukit Jalil~3EhFghiGghiHghi;Taman Desa|Selayang Baru Utara;Petaling Jaya;Kajang;Subang Jaya
Kuki|JP|Shōbu~Ihi0Fi1Hg;Kurihashi~HfIehiJhi1IfgJefgKef2Ijk;Washinomiya~GfjHgIghJgh|Shiraoka;Kazo;Koga
Kulai|MY|Bandar Putra Kulai~0ImJm|Kota Tinggi
Kumagaya|JP|Menuma~HeIhi0Ie1Jefg|Fukaya;Ōta
Kumamoto|JP|Uekimachi-mōno~FdGdjHjKh0JfgKfg;Kotō~1Gj|Yamaga;Mashiki
Kumasi|GH|Tafo;New Tafo
Kunming|CN|Majie@25.03~BfCefDe
Kurume|JP|Tanushimarumachi-toyoki~EjFjGjIfJh0BghiCghijDfghijEghi1Ighi|Yame;Asakura
Kuwait City|KW|Ad Dasmah~Gi
Kyiv|UA|Vyhurivshchyna-Troyeshchyna~KgLgMh;Telychka;Stara Darnytsya;Podil@50.47;Nova Darnytsya;Bortnychi~CijkDhijklEijklFjklGjklmHlm0Ch;Bilychi;Obolon~Ki;Demiyivka;Borshchahivka;Darnytsya Car Repair Plant Microdistrict;Holosiyiv~BhCh1Bg0Em;Pechersk;Svyatoshyn;Dniprovskyi;Desna~KhLfhjMfij2JgKgMh;Solomyanka;Shevchenkivskyi@50.46;Nyvky;Pozniaky;Darnytsya~Im2Hm;Bereznyaky;Voskresenka;Stare Misto;Vynohradar;Teremky-I;Teremky-II;Teremky;Vidradnyi;Oleksandrivska Slobidka;Chokolivka;Darnytskyi Masyv;Livoberezhnyi Masyv;Lisovyi Masyv;Rayduzhnyi Masyv;Vyshhorodskyi Masyv;Priorka;Mostytskyi Masyv;Syrets;Kurenivka;Tatarka;Shulyavka;Lukyanivka;Mykilska Borshchahivka;Kharkivskyi Masyv;Pivnichni Osokorky;Klov;Kybalchych;Pivnichno-Brovarskyi Masyv;Rusanivka;Saperna Slobidka;Minskyi Masyv;Nyzhnya Telychka;Vitryani Hory;Karavayevi Dachi;Pivdenna Borshchahivka;Novobilychi;Nova Zabudova|Boryspil;Obukhiv;Brovary
Kyoto|JP|Arashiyama~HfIf;Kamigyō-ku~IkJlKl0Ll|Ōtsu
Kyōtanabe|JP|Tanabe@34.82~HjIiJi0Hf1Ih|Hirakata;Jōyō
Köln|DE|Porz am Rhein;Nippes;Humboldtkolonie;Deutz;Altstadt Sud;Altstadt Nord;Neuehrenfeld;Bilderstöckchen;Neustadt/Nord;Neustadt/Süd~Gf;Kalk;Rodenkirchen;Mülheim@50.97
Kōka|JP|Minakuchichō-matoba~BfghGe
Kōnosu|JP|Fukiage-fujimi~FhHfiIh0Ff1Fg2Gf3Ig|Higashi-Matsuyama;Yoshimi;Kumagaya;Gyōda
Kōshū|JP|Enzan~HgIfgJefKdefLe0Dl1Ld|Ōtsuki;Yamanashi
La Calera|CL|Hacienda La Calera~FhGde
Lagos|NG|Surulere;Shomolu;Mushin;Makoko;Aliayabiagba;Obalende;Ajegunle;Alimosho;Lekki
Lahore|PK|Model Town
Lake Stevens|US|West Lake Stevens~Jg
Lamezia Terme|IT|Sambiase;Nicastro
Langley|CA|Walnut Grove~0Ief;Willoughby~0GgHgIfJfKfg|Surrey
Las Palmas de Gran Canaria|ES|Centro
Lasarte|ES|Oria~DkIi
Laval|CA|Chomedey~0Eg1EhFghiGi;Duvernay~1HiIi;Laval-des-Rapides~1Ghi;Saint-Vincent-de-Paul~1GhHiIi;Val-des-Arbres~1Hi|Dorval;Montréal
Leeds|GB|Chapel Allerton
Leicester|GB|Humberstone;Evington
Leiden|NL|Merenwijk~Gi
Leipzig|DE|Gohlis~Kg0Lg|Schkeuditz
Leuven|BE|Kessel-Lo;Heverlee~Ig;Blauwput
Leverkusen|DE|Opladen
León de los Aldama|MX|Medina;Centro Familiar la Soledad~0Fd1Kc;La Ermita|Purísima de Bustos;Lagos de Moreno
Lhasa|CN|Chéngguān Qū~BghCghDfghEfghFfghGgHgIgh
Lima|PE|Santiago de Surco;San Isidro;Miraflores;Barranco;Santa Anita - Los Ficus;San Francisco De Borja;Jesus Maria;Breña
Linping|CN|Xingqiao;Tianducheng~CijDhijEghiFfgGdefg0Ck|Hangzhou
Lisbon|PT|Sete Rios;Olivais;Marvila~0Gk;Lumiar~Ig;Carnide~1Hg;Campo Grande;Benfica~2Hg;Belém;Areeiro;Alcântara;Alvalade;São Jorge de Arroios;Parque das Nações;Cidade Universitária;Campo De Ourique|Montijo;Odivelas;Amadora
Liverpool|GB|Speke~Fh0Fi;Garston~Ffi;Fazakerley;Old Swan;Allerton;Kirkdale;Kensington;Belle Vale;Hunts Cross;Norris Green|Ellesmere Port Town
Liège|BE|Grivegnée~Ghi
Logan City|AU|Rochedale South~GgHgIhijJhijKi
London|GB|Worcester Park;Wood Green;Woodford Green;Wimbledon;Willesden;City of Westminster;West Ham;Wembley;Welling;Walthamstow;Wallington;Uxbridge;Upper Norwood;Totteridge;Tottenham;Sutton;Streatham;Stratford;Stepney;South Norwood;Southall;Shepherds Bush;Ruislip;Romford~LiMi;Roehampton;Richmond;Putney;Purley;Ponders End~Ij;Plumstead;Pinner;Palmers Green;Orpington~DhEij0FjkGjk;Notting Hill;Northolt;Norbury;New Malden;New Cross;Morden;Mitcham;Limehouse;Islington;Isleworth;Ilford;Hounslow;Hook;Highbury;Heston;Hayes@51.52;Hayes@51.38;Harrow;Harlesden;Hanworth;Hampton;Greenwich;Greenford;Fulham;Friern Barnet;Finchley;Feltham;Enfield Lock~GijHi;Enfield Town;Eltham;Edmonton;Dagenham;Croydon;Cricklewood;Coulsdon;Chiswick;Chislehurst;Chingford~Jhi;Chessington;Chelsea;Catford;Carshalton;Brent;Bow;Blackwall;Bexley~1Gi;Beckenham;Barnet;Barnes;Barking;Acton;Camden Town;Soho;Bayswater;Pimlico;Kilburn;Chalk Farm;Shadwell;Battersea;Tooting;South Croydon;Hornchurch~2Ik;Surbiton;Becontree;Brixton;Bethnal Green;Canary Wharf;Leytonstone;Hadley Wood;Muswell Hill;Blackheath;Abbey Wood;West Ealing;Golders Green;Earlsfield;Peckham;Holloway;Harringay;Canning Town;Manor Park;Thamesmead;Brockley;Stamford Hill;Archway;Ealing Common;South Ruislip;Wealdstone;East Barnet;Perry Vale;Furzedown;Queenstown;Valence;Seven Sisters;Tottenham Hale;Mayesbrook;Parsloes;Latchmere|Sevenoaks;Dartford;Brentwood
Longueuil|CA|Greenfield Park~Gghi;Laflèche;Saint-Hubert~FgHjIi;Le Vieux-Longueuil~GgHg0Ih|Montréal
Los Angeles|US|Atwater Village~Ii;Boyle Heights;Brentwood@34.05~Ggh;Canoga Park;Chatsworth~IdJd0Ie;Encino;Hollywood@34.10;Koreatown;North Hollywood~HiIiJi;Northridge;Pacific Palisades~DgGi;Reseda;San Pedro~FekGekIj1HfIf;Sawtelle~GgHf;North Hills;Sherman Oaks;Studio City;Sunland;Sylmar~GhKf2Je;Tujunga~Ffg3FhiGi;Universal City@34.14~Ihi;Van Nuys;Venice@33.99~HeIgJh;Wilmington@33.78~FiGjHjJi4Ighi5IjJj;Winnetka;Woodland Hills;West Hills;Silver Lake;Echo Park;Valley Glen;Vermont Square;Mid-City|Simi Valley;Rancho Palos Verdes;Santa Clarita;Glendale;Carson;Long Beach
Los Reyes Acaquilpan|MX|La Magdalena Atlicpac~0Gj1Hk2IijJg|Ixtapaluca;Chicoloapan de Juárez;Santa María Chimalhuacán
Louisville|US|Fern Creek~Ih;Highview;Newburg;Okolona;Pleasure Ridge Park;Valley Station
Lower Hutt|NZ|Wainuiomata~Lk
Luanda|AO|Maianga;Benfica;Cazenga;Golfe;Camama;Talatona;Kikolo;Mulenvos;Kilamba;Ingombota;Nova Vida;Rangel;Samba;Sambizanga;Kima Kieza;Hoji ya Henda
Lubao|PH|Santa Cruz@14.91~EkFk0Ck|Sasmuan
Ludwigshafen am Rhein|DE|Gartenstadt
Luhansk|UA|Shevchenkivskyi@48.56;Verhunskyi;Vilkhivskyi;Kamyanobridskyi;Skhidni Kvartaly
Lushui|CN|Liuku
Luzern|CH|Littau~FgGghIh
Lviv|UA|Sykhiv;Novyi Lviv
Lyon|FR|Lyon 02;Lyon 03~Ii;Lyon 04;Lyon 05;Lyon 06~0Hi;Lyon 07;Lyon 08~Ii1Ghi2Hi;Lyon 09;Lyon 01|Villeurbanne;Vénissieux;Bron
Macau|MO|Nossa Senhora de Fátima;Santo António;São Lázaro;São Lourenço;Taipa;Lai Chi Van;Luhuan;Zhuojiacun;Sé
Madrid|ES|Villaverde~Fg0Gf;Vicálvaro;Vallecas;Tetuán de las Victorias;Puente de Vallecas;Peña Grande;Valdebernardo;Moratalaz;Prosperidad;Alameda de Osuna;Hortaleza;Fuencarral~Jh;Entrevías;El Goloso~GiHi1Ii;Campamento~Ihi0Fi2GfgHg3Ig;Ciudad Lineal;Chamartín;Canillejas;Canillas;Barajas de Madrid~1Jg;Aravaca~FhGg3Hf;Pinar de Chamartín;Moncloa-Aravaca;Arganzuela;San Blas-Canillejas;Latina;Usera;Salamanca@40.43;Chamberí;Carabanchel;Madrid Centro;Retiro;Lavapiés;Cuatro Caminos;El Viso;Fuencarral-El Pardo;Villa de Vallecas~Gj;Almendrales;Justicia;Casco Histórico de Vallecas~EjFgj4DhiEghi5Dj;Castellana;Casco Histórico de Vicálvaro~Fi6GijHj;Apostol Santiago;Niño Jesús;Lista;Embajadores;Valdezarza;Nueva España;Chopera;Ibiza@40.42;Puerta del Angel;Recoletos;Gaztambide;Goya;Fuente del Berro;Arapiles;Imperial;Acacias;Palacio;Universidad;Legazpi;Delicias@40.40;Palos de Moguer;Pacífico;Adelfas;Estrella;Guindalera;Ciudad Jardín;Hispanoamérica;Berruguete;Castilla;Bellas Vistas;Castillejos;Almenara;Valdeacederas;Trafalgar;Almagro;Rios Rosas;Vallehermoso;Costillares;Argüelles;Pilar;Lucero~HgIg;Vista Alegre;Comillas;Opañel;La Paz;Pueblo Nuevo;Concepción;Valverde~IiJh;Las Águilas~Gh0Gg;Puerta Bonita;Cármenes;Aluche~Ig;San Isidro@40.40;Mirasierra;Ciudad Universitaria;Numancia;Buenavista~FhGfgh;Abrantes;Orcasitas~Gg;Quintana;Marroquina;San Fermín;Moscardó;Pradolongo;Portazgo;San Diego;Palomeras Bajas;Palomeras Sureste;Media Legua;Fontarrón;Vinateros;Ventas;San Pascual;Piovera;Pinar del Rey;San Cristobal~Ggh;Los Rosales;Los Angeles;Santa Eugenia;Valdefuentes~Igh1Ii;Butarque~FghGghi4EhjFi7Ei;Simancas;Arcos;Rosas~Hi;Rejas~GhiHjIj|Leganés;Alcobendas;Alcorcón;Pozuelo de Alarcón;Getafe;San Martín de la Vega;Rivas-Vaciamadrid;Pinto
Madurai|IN|Tirupparangunram;Paravai~Mgh0Mi;Tiruppālai~0MeNf;Melmadai;Anuppānadi;Vandiyūr;Vilāngudi;Ānaiyūr;Nāyanakulam;Kannānendal;Avaniyāpuram|Vadipatti
Mafikeng|ZA|Mmabatho
Magdeburg|DE|Neue Neustadt
Mahdia|TN|Zouila
Maia|PT|Vermoim~Ki0Jj1Lfg|Trofa;Vila do Conde
Mainz|DE|Gonsenheim~0GfHf1Jgh|Ingelheim am Rhein;Wiesbaden
Makati City|PH|Bel Air~0HfIg|Manila
Makiyivka|UA|Khanzhonkove;Tsentralno-Miskyi@48.06;Khanzhonkivskyi;Hruzkyi;Hirnytskyi;Berestovskyi~Ggh
Malacca|MY|Klebang Besar;Kampung Tanjung Minyak;Kampung Kerubong~0GijHgiIfgiJgh;Kampung Bukit Baharu;Bukit Rambai;Kawasan Perindustrian Cheng|Alor Gajah
Malmö|SE|Limhamn
Mamoudzou|YT|Mtsapéré~Ie0Ifg|Koungou
Manchester|GB|Old Trafford~Ih0Ig;Longsight~1Gj;Manchester City Centre~HgIg0Jg|Salford;Stockport
Manila|PH|Santa Cruz@14.60;Quiapo;Port Area~Eh0Ef1Eg;Paco~2Ji;Binondo|Cavite City;Pasay;Quezon City
Manouba|TN|Den Den
Maple Ridge|CA|Haney
Marikina City|PH|Calumpang~GiIg0Gh1Hfg|Pasig City;Quezon City
Marilao|PH|Loma de Gato~Fgh0Eh1Fi|Valenzuela;Meycauayan
Mariupol|UA|Pravyi Bereh;Livyi Bereh@47.11
Marseille|FR|Saint-Loup;Sainte-Marguerite@43.26;Mazargues;Les Olives~Hhi;La Pomme;Marseille 01;Marseille 02;Marseille 03;Marseille 04;Marseille 05;Marseille 06;Marseille 07;Marseille 08;Marseille 10;Marseille 09;Marseille 11;Marseille 12;Marseille 13;Marseille 14;Marseille 15~HfgIg;Marseille 16~Igh;La Blancarde;Le Camas;Saint-Barthélémy
Massa|IT|Marina di Massa~Gk
Matosinhos|PT|Leça da Palmeira~0Ki1Mh|Maia;Vila do Conde
Matsuyama|JP|Hōjō~GnHnIklmnJjklmKjklmLijklMjk0Fn|Imabari
Melbourne|AU|Yarraville;Wollert;Wheelers Hill;Werribee;Wantirna South;Truganina;Thornbury;Thomastown;Templestowe;Tarneit;Springvale;South Yarra;Seaford;Saint Kilda;Saint Albans;Rowville;Ringwood;Richmond;Reservoir;Preston;Port Melbourne;Point Cook;Pascoe Vale;Officer~GiIij;North Melbourne;Northcote;Noble Park;Narre Warren;Mulgrave;Mount Waverley;Mount Martha;Mornington~Hij;South Morang;Mooroolbark;Moonee Ponds;Mitcham;Mill Park;Mernda;Lilydale;Lalor;Keysborough;Kew;Hawthorn South;Hawthorn;Hampton Park;Greenvale;Greensborough;Glen Waverley;Glenroy;Glen Iris;Glenferrie;Frankston East~Hj;Frankston;Footscray;Essendon;Epping@-37.65;Eltham;Doreen;Doncaster East;Doncaster;Deer Park;Dandenong;Croydon;Cranbourne;Craigieburn;Coburg;Clayton;Caulfield North;Carrum Downs~Fj;Carnegie;Carlton;Camberwell;Brunswick;Brighton;Boronia;Berwick;Bentleigh East;Bentleigh;Ascot Vale;Cheltenham;Caroline Springs;Hoppers Crossing;Ferntree Gully;Southbank;Docklands;Elwood;Burwood@-37.85;Balwyn North;Malvern East;Brighton East;St Albans;Endeavour Hills;Taylors Lakes;Roxburgh Park;Wyndham Vale;Hillside;Bundoora;Keilor East;Cranbourne East;Cranbourne North;Cranbourne West;Narre Warren South;Dandenong North;Frankston South~Fg;Sunshine West;Altona Meadows;Taylors Hill;City of Port Phillip;Melbourne City Centre
Memphis|US|Cordova~EjKhi0Ek;New South Memphis|Collierville
Menifee|US|Sun City@33.71~IfJgh
Metairie|US|Metairie Terrace
Metepec|MX|San Jerónimo Chicahualco~0Hj1Ighi;San Francisco Coaxusco~Jh1HgIgh;San Salvador Tizatlalli|San Mateo Atenco;Toluca
Mexico City|MX|Xochimilco;Álvaro Obregón;Gustavo Adolfo Madero~GklIjklJjklKij0Hl1HmIm2JhiKhLh;Tlalpan;Tláhuac;Polanco;Magdalena Contreras;Iztapalapa;Iztacalco~HjIj;Delegación Cuajimalpa de Morelos~3HgIi;Coyoacán;Azcapotzalco~Hf2If;San Lorenzo Acopilco~GfgHfgIh4BiCgDfgEfFefg5Ge;Benito Juarez;Venustiano Carranza@19.44~IlJkl;Miguel Hidalgo~HfIg3Ge6Gf;Cuauhtémoc@19.45;Benito Juárez;Colonia del Valle;Colonia Lindavista;Colonia Nativitas|Ecatepec de Morelos;San Salvador Atenco;Tlalnepantla;Huixquilucan;Ocoyoacac;Lerma de Villada;Naucalpan de Juárez
Miami Gardens|US|Carol City;Norland
Miami|US|Allapattah;Coconut Grove~EjFhijGghijHg0CiDhiEghiFg1Ff;Flagami~0Hi2Jg;Little Havana|Coral Gables;Pinecrest;Doral
Midori|JP|Ōmamachō-ōmama~HcijIcijkJcjkKckl
Milan|IT|Quarto Oggiaro;Barona;Città Studi~Ii;Greco;Brera;Parco Lambro - Cimiano~0GiHi;Gallaratese;Giambellino;Bande Nere;Padova;Adriano~0Gi1Hh2Hi;Umbria - Molise;Corsica~0Gi;Selinunte;Stadera;Tortona@45.45;Duomo;Magenta - S. Vittore;Lodi - Corvetto~Hi0Ii;Washington;Navigli;Dergano;Buenos Aires - Venezia;Pagano;Sarpi;Centrale;Loreto;Isola;De Angeli - Monte Rosa;Forze Armate~Gg;Ticinese;Porta Romana;Chinatown|Segrate;Sesto San Giovanni;Cologno Monzese
Millcreek|US|East Millcreek~GhKg0IghJghKh|Salt Lake City
Mima|JP|Wakimachi~FkHkMg0Gk1Mf|Yoshinogawa;Takamatsu
Minami-Alps|JP|Minamiarupusu
Minamiawaji|JP|Fukura~FeGdHcdIbcJb
Minamichita|JP|Toyohama~0Jk|Nishio
Minamisatsuma|JP|Kaseda-shirakame~FkGkHklIlmJmKmMkNi
Minamiuonuma|JP|Shiozawa~FbGbcHbcdIcdJe;Muikamachi
Minneapolis|US|Longfellow Community~0EjFijGijHjIijJi|Saint Paul
Minsk|BY|Uschod;Kamiennaja Horka
Misato|JP|Kogota~EeFeGeHfIjJgKgLh0JjKjLj1Mi|Ōsaki;Kurihara
Miskolc|HU|Diósgyőr
Mitaka|JP|Inokashira~Ig0Fh|Tokyo
Miyakojima|JP|Hirara
Miyama|JP|Setakamachi-takayanagi~FefGfHfIh0EeHgIg|Yanagawa
Miyawaka|JP|Miyata~EgFij
Mobile|US|Tillmans Corner
Mombasa|KE|Jomvu
Monaco|MC|Monte-Carlo
Montréal|CA|Ahuntsic-Cartierville~Hh;Cartierville~Hg;Notre-Dame-de-Grâce~Hi;Pierrefonds~Gi;Saint-Laurent;Saint-Léonard;Saint-Michel;Verdun;L'Île-Bizard–Sainte-Geneviève~0Ji;Ville-Émard;Snowdon;Saint-Henri;Mile End;Parc-Extension~Hh;Outremont;Desmarchais-Crawford~Fj;Ile-des-Soeurs~1GiHi;Le Plateau-Mont-Royal;Ville-Marie;Le Sud-Ouest~Ih;Mercier–Hochelaga-Maisonneuve~Ij2Hj;Montréal-Nord~Ih;Pierrefonds-Roxboro~Fh0IghijJhiKi;Rivière-des-Prairies–Pointe-aux-Trembles~0HfgIfghJhij3Kij;Rosemont–La Petite-Patrie;Villeray–Saint-Michel–Parc-Extension|Laval;Brossard;Longueuil;Terrebonne
Moscow|RU|Zyuzino;Zyablikovo;Zhulebino~Hi0Gh1Ji;Zamoskvorech’ye;Yasenevo;Vykhino-Zhulebino;Vostryakovo@55.67;Altuf’yevskiy;Vorob’yovo;Nagornyy;Novovladykino;Veshnyaki~1Hj;Vatutino~IghJg;Vagonoremont~2Hf;Troparëvo;Tyoply Stan;Tekstil’shchiki;Taganskiy;Sviblovo;Strogino~GgHg;Solntsevo;Sokol’niki;Sokol@55.80;Slobodka;Shchukino;Severnyy~GfHkIk3GhijHijIghijJhijkKhijkLijk;Setun’;Semënovskoye;Rublëvo~GefHdefgIgi4FdGd;Rostokino;Ramenki;Kotlovka;Annino@55.58/37.60;Pokrovskoye-Streshnëvo;Ryazanskiy;Novo-Peredelkino;Otradnoye@55.87;Ostankinskiy;Orekhovo-Borisovo Severnoye;Ochakovo-Matveyevskoye;Novyye Kuz’minki;Novyye Cherëmushki;Novokuz’minki;Novokhovrino~Ig;Novogireyevo;Nikulino;Nikol’skoye@55.68;Mikhalkovo;Matveyevskoye;Mar’ino;Yaroslavskiy~HhiIg;Lyublino;Luzhniki;Likhobory;Lianozovo~IiJjKij3IhJhi;Leonovo;Leninskiye Gory;Tsaritsyno;Lefortovo;Kuz’minki;Kuskovo;Kur’yanovo;Kuntsevo;Biryulëvo Zapadnoye;Presnenskiy;Kozhukhovo;Kozeyevo;Kolomenskoye;Khoroshëvo-Mnevniki;Kastanayevo;Kapotnya~5Hi;Izmaylovo;Ivanovskoye~Hi1IiJi;Gol’yanovo~HjIjKhi1GijHiIhiJghijkKj;Fili;Dorogomilovo;Davydkovo;Cherëmushki;Brateyevo;Bol’shaya Setun’;Bogorodskoye;Biryulëvo;Bibirevo~Ii;Babushkin~HikIhi1GjHj3Ij;Amin’yevo;Alekseyevka~5GiHi;Levoberezhnyy~Ih;Chertanovo Yuzhnoye;Zagor’ye;Orekhovo-Borisovo;Metrogorodok;Vostochnoe Degunino;Obruchevo|Kotel’niki;Balashikha;Dolgoprudnyy;Mytishchi;Krasnogorsk;Lyubertsy
Mosul|IQ|Al Mawşil al Jadīdah~Lef
Mueang Nonthaburi|TH|Bang O~FfghGfghiHgJg0Gj1HefIef2Ig|Bangkok;Bang Kruai;Bang Len
Mumbai|IN|Gorai;Dhārāvi;Borivli~0HkIl;Powai|Thāne
Munich|DE|Pasing;Bogenhausen
Muntinlupa|PH|Tunasan~Ghi0GjHk;Putatan~0Hlm;Cupang~GgHgIl;Bayanan~0Hlm1Kk2Kl;Poblacion~Fh3Ffg4GeHe5Gf;Ayala Alabang~GeIgJg5HefIf|San Pedro;Taguig;Binangonan;Dasmariñas;Imus;Bacoor
Murcia|ES|El Palmar
Musashimurayama|JP|Yokota~0Ggh1Hf2IhJhi|Tachikawa;Mizuho;Tokorozawa
Musashino|JP|Sakai@35.71~0GgHg1Gh|Koganei;Mitaka
Mykolayiv|UA|Bohoyavlenskyi
Myoko|JP|Arai@37.00~Lde
Nacka|SE|Boo~GjJfg0Jh|Lidingö
Nagaoka|JP|Tochio-honchō~CkHfIfJgKh0CjDkl1FmGmHmnImJmKijklmLijklMjk|Uonuma;Sanjō
Nagareyama|JP|Minaminagareyama~GgHg0Ghj|Matsudo
Nagoya|JP|Haruta~Hg0Ig|Ama
Nairobi|KE|Pumwani;Lang'ata;Imara Daima Estate
Namur|BE|Jambes~Il
Nanaimo|CA|Harewood
Nanchang|CN|Changleng
Nanchong|CN|Gaoping
Nanjing|CN|Xiaolingwei
Nantong|CN|Jinsha
Nanto|JP|Fukumitsu~EcFcGcHcKefg0IcdJd1Kh;Nanto-shi~GklHk1Jfg|Kanazawa;Oyabe
Naples|IT|Vomero;Soccavo;Secondigliano;San Giovanni a Teduccio;Posillipo;Ponticelli;Poggioreale;Piscinola;Pianura~0Gg1Ih;Miano;Fuorigrotta;Barra~2Gi;Bagnoli~0IgJg;Stella;San Carlo All'Arena;Chiaia;Chiaiano;Vicaria;San Ferdinando;Pendino;Arenella;Avvocata;Montecalvario;Scampia~3Ih;San Pietro a Patierno~4Ii;San Lorenzo|Pozzuoli;Marano di Napoli;Portici;Melito di Napoli;Casoria
Nashville|US|Hermitage@36.20~HjIjKh0Ki|Hendersonville
Nasimshahr|IR|Nasīm Shahr
Nasukarasuyama|JP|Karasuyama~Fe
Nasushiobara|JP|Kuroiso~DkEhLe
Navi Mumbai|IN|Airoli~Jhi0FfGfHfgIg1GkHjklIjkJj|Mumbai;Thāne
Navotas|PH|Tanza~HiIi0Fcd1Ih|Manila;Malabon
Navsari|IN|Vijalpor
Nawāda|IN|Bhadauni~GeHdId
New Taipei City|TW|Yingge~HfIfJghiKhiLhi;Danshui~FkGklHlmIm;Shulin~IefJeKe;Banqiao~Fl;Sanxia~0CiEg;Sanzhi~CjDjkEk;Xizhi~EeFeGlHijkIhijJhiKghLgh|Taoyuan
New York City|US|Astoria;Bath Beach;Baychester;Bayside@40.77;Bensonhurst;Borough Park;Brighton Beach;The Bronx;Brooklyn;Brooklyn Heights;Brownsville@40.66;Bushwick;Cambria Heights;Canarsie;Chinatown@40.72;College Point;Coney Island~Cg;Corona@40.75;Cypress Hills;Dyker Heights;East Elmhurst;East Flatbush;East New York;East Tremont;East Village;Elmhurst@40.74;Emerson Hill;Far Rockaway;Flatbush;Flatlands;Fordham;Forest Hills@40.72;Fort Hamilton;Fresh Meadows;Glendale@40.70;Graniteville;Gravesend;Great Kills;Greenpoint;Harlem;Hell's Kitchen;Hillside@40.71/-73.79;Hollis;Howard Beach;Hunts Point;Jackson Heights;Jamaica;Kensington;Kew Gardens;Kings Bridge;Laurelton;Long Island City;Manhattan@40.78;Mariners Harbor~Hf0Hh1Igh2Jg;Maspeth;Melrose@40.82;Middle Village;Morris Heights;Morrisania;Mott Haven;New Springville;Ozone Park;Park Slope;Parkchester;Port Richmond@40.63~Igh1Jg;Queens Village;Queens;Rego Park;Richmond Hill;Ridgewood@40.70;Rosedale@40.66;Rossville@40.55;Sheepshead Bay;South Ozone Park;Springfield Gardens;Staten Island;Sunnyside@40.74;Terrace Heights;Throgs Neck;Tremont;Unionport;University Heights;Upper West Side;Van Nest;Wakefield@40.90;Washington Heights~Ig;Whitestone;Williamsburg@40.71;Woodhaven;Woodrow;Woodside;Manhattan Valley;Morningside Heights;East Harlem;West Village~Hg;Briarwood;Times Square;Gramercy Park;Kew Gardens Hills;Financial District~Gf3Ff;Sunset Park~If3Jf|Bayonne;Elizabeth;Newark;Jersey City
Newcastle upon Tyne|GB|Gosforth
Niakoul Rab|SN|Jaxaay Parcelle Niakoul Rap~Fgh
Nice|FR|Saint-Roch;Les Moulins;Plaine du Var~HgIg
Nieuw-Vennep|NL|Nieuw-Vennep - Getsewoud
Niigata|JP|Shirone;Niitsu-honchō~FiGkIj0Hj;Maki~Fhij;Kameda-honchō|Agano
Nijmegen|NL|Lindenholt~FgIh0Gg1Hg|Wijchen;Beuningen
Nikkō|JP|Imaichi~CefghDghFm0Gm|Utsunomiya
Ningbo|CN|Zhaobaoshan
Nishio|JP|Ishiki~0EgFfg1IfJf|Minamichita;Hekinan
Nishitokyo|JP|Tanashichō~Ig
North Vancouver|CA|Lower Lonsdale~0Gg;Central Lonsdale|Vancouver
Norwich|GB|Bowthorpe
Nottingham|GB|Basford
Nouakchott|MR|Ksar~GiHi;Tevragh Zeina
Novosibirsk|RU|Akademgorodok
Nāgercoil|IN|Āchāripallam Vāniyakudi
Odesa|UA|Cheremushky;Moldavanka
Ogōri|JP|Yamaguma~Gh0Hi|Asakura
Omaezaki|JP|Ōyama~0Lgkl|Kikugawa
Ottawa|CA|Alta Vista;Bridlewood;Centretown~Ih;Gloucester;Kanata;Nepean;Ottawa South;Stittsville;Vanier@45.44~IfJghKh;Orléans;Fallingbrook~0JfgKfghijLgh|Gatineau
Oxford|GB|Cowley
Padua|IT|Arcella
Palakkad|IN|Ambikāpuram
Pallāvaram|IN|Pammal;Anakaputhur~0HgIg|Kavanur
Palm Springs|US|Lake Worth Corridor~0Ehi|Boynton Beach
Palma|ES|Son Rapinya~HfIf;Sant Agustí~DeEeFeGeHfIfJf
Palmetto Bay|US|Cutler~Gg0Ijkl|Coral Gables
Pamplona|ES|Iturrama;Ermitagaña;Primer Ensanche;Segundo Ensanche
Panama City|PA|Tocumen;Río Abajo~Jgh;Pedregal@9.07~Hf;Parque Lefevre;Las Cumbres~Fi;La Cabima;Juan Díaz;El Chorrillo~Fg0GfgHf;Curundú~IeJe;Ancón~HefIeJe0Gf;Alcalde Díaz~GefHfIfgJg;Nuevo Belén|Veracruz
Panjin|CN|Panshan
Panvel|IN|Kharghar~EgGgHgJfKfg
Paramaribo|SR|Rainville;Flora;Blauwgrond;Munder Buiten;Tammenga;Welgelegen;Beekhuizen;Pontbuiten;Latour;Weg naar Zee
Paranaque City|PH|Baclaran~GiHiIfgh0Fg1GeHe2Ie3Jg;Banco Filipino Homes~GgIj4GhiHij|Las Piñas;Cavite City;Pasay;Manila;Muntinlupa
Paris|FR|Paris 15 Vaugirard;Paris 03 Temple;Paris 12 Reuilly;Paris 11 Popincourt;Paris 16 Passy;Paris 05 Panthéon;Paris 07 Palais-Bourbon;Paris 09 Opéra;Paris 14 Observatoire;Paris 20 Ménilmontant;Paris 06 Luxembourg;Paris 04 Hôtel-de-Ville;Paris 13 Gobelins;Paris 10 Entrepôt;Paris 08 Élysée;Paris 19 Buttes-Chaumont~0Ig;Paris 18 Buttes-Montmartre~0Ii;Paris 02 Bourse;Paris 17 Batignolles-Monceau;Paris 01 Louvre;Quinze-Vingts;Picpus;Paris 10e Arrondissement;Hôpital Saint-Louis;Porte Saint-Denis;Porte Saint-Martin;Saint-Vincent de Paul;Paris 11e Arrondissement;Folie Méricourt;Roquette;Saint-Ambroise;Sainte-Marguerite@48.85;Paris 12e Arrondissement;Bel-Air;Paris 13e Arrondissement;Croulebarbe;Gare;Maison Blanche;Salpêtrière|Saint-Denis
Parma|IT|Pablo
Pasir Gudang|MY|Kampung Pasir Gudang Baru~0Hfg;Masai~0GghiHfghi|Johor Bahru
Peabody|US|South Peabody~Gg0Gf1Ghi|Lynn;Salem
Pearl City|US|Waiau-Pacific Palisades
Perth|AU|Scarborough;Gosnells;Canning Vale;Ballajura;Willetton;Ellenbrook;Dianella;Duncraig;Morley;Thornlie;Landsdale
Pervouralsk|RU|Talitsa@56.88~DiFf0Djk|Yekaterinburg
Petaling Jaya|MY|Kota Damansara~Gf0HfIfJg;Damansara Damai~0GgHg1HhiIhiJhi;Bandar Sri Damansara~1IhJh;Tropicana Indah;Ara Damansara~HfIf2Fg0Ggh;SS2;Bandar Utama|Shah Alam;Selayang Baru Utara;Subang Jaya
Philadelphia|US|Cobbs Creek;Elmwood;Fishtown~Gi0Hj;Haddington;Hartranft;Kingsessing;Overbrook;Pennsport;Point Breeze;Port Richmond@39.99~0Fh;Rittenhouse;Strawberry Mansion;University City@39.95;Wharton;Whitman;Bustleton;Fox Chase~HfgIgh;Frankford@40.01;Holmesburg;Hunting Park;Juniata Park;Lawndale@40.05;Logan@40.03;Nicetown-Tioga;Olney@40.04;Oxford Circle;Parkwood Manor~GhHhiIhJg;Rhawnhurst;Somerton@40.12~HiIij;Tacony;West Oak Lane~IjJi1IgJgKg;Wissinoming;East Mount Airy~1IhJghKh;Center City;Lower Moyamensing|Camden;Springfield
Phnom Penh|KH|Boeng Kak Pir
Phoenix|US|Deer Valley~0EfFefGdefHefIef1HdIdJcdeKcdeLde;Maryvale~Idefghi;Alhambra@33.50~Ig;Ahwatukee Foothills~FijkGkHiIijkJjk2Gij3HjklIl;Encanto;Central City|Glendale;Peoria;Chandler;Tempe
Phuket|TH|Ban Talat Yai;Ban Talat Nua;Wichit~If0Jg|Ban Ratsada
Pimpri-Chinchwad|IN|Pimpri~Fi
Plymouth|GB|Plymstock
Podolsk|RU|Klimovsk~BghiCghGmIl
Pointe-Noire|CG|Loandjili
Poltava|UA|Podil@49.60;Kyivskyi@49.61;Shevchenko
Pomezia|IT|Torvaianica~Gi0Ke|Rome
Ponmana|IN|Ayanavelikulangara Vadakku~0FijGijk1Hi2Igh|Chavara;Thodiyoor;Karungappalli
Porac|PH|Manibaug Pasig~0Kef|Angeles City
Porbandar|IN|Chhaya
Port Dickson|MY|Lukut~0HmIm|Seremban
Port Said|EG|Al-Manākh
Port-de-Paix|HT|Ti Port-de-Paix
Portland|US|Lents
Porto|PT|Paranhos~0Ii;Lordelo do Ouro;Campanhã~Fi1GiHi;Bomfim;Aldoar~Ig|Maia;Gondomar
Portsmouth|GB|Southsea
Potsdam|DE|Babelsberg;Stern
Prachin Buri|TH|Prachin Buri Town
Prague|CZ|Žižkov;Záběhlice;Vysočany;Vršovice;Střížkov;Stodůlky;Staré Strašnice;Smíchov;Řepy;Prosek;Nusle;Nové Město;Modřany;Michle;Libeň;Letňany;Krč;Královské Vinohrady;Košíře;Kobylisy;Hostivař;Horní Měcholupy;Holešovice;Hlubočepy;Háje;Dejvice;Chodov;Braník;Bohnice;Černý Most
Pretoria|ZA|Mabopane;Ga-Rankuwa
Pune|IN|Khadki;Shivaji Nagar
Pushkino|RU|Zavety Il’icha~0Gb|Mytishchi
Pyongyang|KP|Man’gyŏngdae-ri
Qianjiang|CN|Zhoubai
Qingpu|CN|Xiayang~DjEk0CiDhEg|Songjiang
Qom|IR|Shahrak-e Pardīsān
Queluz|PT|Massamá~0FhGghi1HghiIh|Oeiras;Sintra
Quetta|PK|Kot Malik Barkhurdar
Quezon City|PH|Talipapa~HfgIfgJf0Jg;Novaliches Proper~Gf1He0HfIfgJij;Bagong Pagasa;Commonwealth;Bagong Silangan~2Ii0Kg3Lh|Caloocan;Valenzuela;Rodriguez;San Jose del Monte
Québec|CA|Beauport~Gijkl;Charlesbourg;Sainte-Foy~CjkDjkEjkFk0DiEhFh;La Haute-Saint-Charles;La Cité-Limoilou;Les Rivières;Sainte-Foy–Sillery–Cap-Rouge~0Gj;Cap-Rouge~ElFlGf0CfghijDfghijkEfghijkFfghijkGhijHj1GgHf|Lévis;Saint-Augustin-de-Desmaures
Raipur|IN|Birgaon
Raleigh|US|West Raleigh
Rawang|MY|Bandar Country Homes~0FiGfghHfgIfg;Bandar Tasik Puteri~1EhFghGefgHf0FiGhiHghiIi|Selayang Baru Utara;Kuala Selangor
Reading|GB|Lower Earley~EiFhiGhiHiIijJjKj0Egh|Wokingham
Regina|CA|Arcola East;Dewdney East
Richmond|CA|Brighouse-City Centre;Broadmoor;Seafair;Steveston~CfgDefghEghiFhi;Blundell
Riga|LV|Dārzciems~CjFl
Rio de Janeiro|BR|Sepetiba;Ipanema@-22.98;Freguesia~KeLeMij0LfghMfgh;Cordovil~Ii;Leblon;Botafogo~HlIk;Copacabana;Acari;Barra da Tijuca;Rocinha;Vidigal;Estácio;Catete~Hk;Santa Teresa@-22.92;Taquara@-22.93|Magé
Riyadh|SA|‘Irqah~KgLh
Rochester|GB|Strood
Rockingham|AU|Baldivis~KghLij
Rome|IT|Tor di Quinto;Nomentano;Acilia-Castel Fusano-Ostia Antica~JfgKfLf0Hf;Esquilino;Infernetto;Casal Palocco;Della Vittoria;Ostiense;Portuense;Trionfale;Gianicolense;Appio Latino;Pinciano;Labaro;Malafede;Casal de' Pazzi~1Il;Giardinetti-Tor Vergata;Casal Bertone|Fiumicino;Guidonia Montecelio
Rostock|DE|Kröpeliner-Tor-Vorstadt
Rotterdam|NL|Schiebroek~Ig0If;Ommoord~GjIh;Groot IJsselmonde~1Gh2HhIi3Jh|Pijnacker;Barendrecht;Ridderkerk;Capelle aan den IJssel
Rufisque|SN|Rufisque est
Saanich|CA|Gordon Head;Carey
Sado|JP|Ryōtsu-minato
Sagamihara|JP|Aihara~IefghijJdef0Id;Bunkyo~IiJi|Hachiōji
Saguenay|CA|Chicoutimi;La Baie;Jonquière
Sagunto|ES|Grao de Murviedro
Saint John|CA|Saint John West
Saint Petersburg|RU|Sosnovka;Uritsk;Staraya Derevnya;Sosnovaya Polyana~0FcdefGdefgHde;Shushary;Rybatskoye;Ozerki;Novaya Derevnya;Komendantsky aerodrom;Kupchino;Kolomyagi;Grazhdanka~HkIkJkKkLkl;Gorelovo~0DkEijkFhijklGfhijkHefijkIdefg;Dachnoye~0Dh;Avtovo;Obukhovo;Kurortnyy;Chernaya Rechka;Untolovo;Petrogradka;Vasyl'evsky Ostrov;Parnas~Im;Kalininskiy;Krasnogvargeisky~HkIjJijKi;Admiralteisky;Krestovskiy ostrov;Akademicheskoe;Finlyandskiy;Centralniy;Svetlanovskiy;Sampsonievskiy|Lomonosov
Saint-Denis|FR|Pierrefitte-sur-Seine~0Hi1Ii|Stains;Sarcelles
Saitama|JP|Yono;Iwatsuki~HiIi0IgJg1Jh;Sashiōgi~Ji2HgIg3Jgh|Hasuda;Shiraoka;Kawagoe;Ageo
Saito|JP|Tsuma~0Ij|Shintomi
Sakai|JP|Maruoka~JghKhklLh0Efg1IklmJklm2JijKijLi|Fukui;Kaga;Awara
Sakuragawa|JP|Makabe~HeIe0EeFdGe1Jl;Iwase~GelHeklIlKfLhi1Fl0Ie2Je3Lg|Chikusei;Ishioka;Mooka;Mashiko
Sakura|JP|Ujiie~Gik0FdefgGcdefgJc1Gl|Utsunomiya;Nasukarasuyama
Salem|IN|Kondalampatti
Samambaia|BR|Pôr do Sol~HeIdiJi0GdHcdIc1Ij|Ceilândia;Brasília
Sama|ES|La Felguera~Je0Hd|Oviedo
San Diego|US|La Jolla;Mira Mesa;Rancho Penasquitos~Hj
San Fernando|PH|Telabastagan~HgIh0Gg1HjIj2IiJi;Bulaon~HjIjJk1HiIiJghijKj|Porac;Mexico;Angeles City
San Francisco|US|Chinatown@37.80~Ik0Jk;Mission District;Parkside;Noe Valley;Visitacion Valley;Bayview-Hunters Point|Oakland
San Jose|US|Alum Rock
San Mateo|PH|Malanday@14.71/121.13~HkJhijKhiLh0EkFm1Ih2JgKg3Lg|Antipolo;Rodriguez;Quezon City;San Jose del Monte
San Pablo|PH|Del Remedio~0HfIfg|Calauan
San Vicente de Tagua Tagua|CL|San Vicente
Sandy|US|Sandy Hills~Ii
Sanmu|JP|Narutō~EhFghGfg0He|Tōgane
Sano|JP|Tanuma~HkIdkJjkKkLjkMj0Nh1Ni|Tochigi;Kanuma
Santa Clarita|US|Canyon Country
Santa Rosa|PH|Pulong Santa Cruz~ChFiIf0CgDghiEhi1Df2EfFefGe3GfHfgIgh|Calamba;Cabuyao;Silang;Biñan
Santiago|CL|Renca;Quilicura~Jde0KefgLfg1KhiLh;Peñalolén~Cij;Ñuñoa;Maipú~Gj2Fi;La Pintana~EhFhGfiHfiIij3Dg2EgFg;Lo Prado|Lampa;Colina;San Bernardo;Buin
Santo Domingo|DO|Villa Francisca~Ji;Villa Consuelo;Cristo Rey;Ciudad Nueva;Bella Vista~If0Hf|Santo Domingo Oeste
Sanyo-Onoda|JP|Onoda~HlImJmKmLl
Sasaguri|JP|Wakasugi~Hg0Gh1JefKe|Sue;Fukuoka
Saskatoon|CA|Nutana Sector;Core Neighbourhoods;Lakewood;University Heights;Confederation;Lawson;Stonebridge
Sassari|IT|Monte Rosello
Sayreville|US|Sayreville Junction~0Jh|Edison
Seattle|US|Columbia City~HiJh0Gi|Mercer Island
Seoul|KR|Siheungdong~FhijGf0EfFefgGg1Gi|Gwangmyeong;Anyang-si
Serekunda|GM|Manjai Kunda;Kotu;Faji Kunda;Bununka Kunda;New Jeshwang~Hh0HijIhi;Talinding|Kanifing
Seremban|MY|Taman Senawang Indah~FmGn0EkFklGlmHn1HlmIlmnJlmKlmLl;Seremban 2;Bandar Sri Sendayan~2CjDhijEefghFdefGde|Rembau;Kuala Pilah;Port Dickson
Sevastopol|UA|Korabelna Storona
Shah Alam|MY|Kampung Baru Subang;Elmina~0Jg;Denai Alam~1GeHe;Setia Alam~FhGgh1HgIfgJfgKfgh|Selayang Baru Utara;Klang
Shanghai|CN|Zhabei;Yangpu;Yanghang~GiHiIi0GghHfghIfgh;Xuhui;Songnan~GghHghiIgh;Qibao~1FefgGefgHf2GcdHcdeIcdeJcde;Putuo~0Kef;Pudong;Pengpu;Minhang~1GfgHefIef;Miaohang~Ihi0Ig;Jinqiao~3LmMklNj;Jing’an@31.22;Hongkou;Gucun~Ecd0EefFfghGfghiHefghiIfghJgh4FdeGdeHd;Dachang@31.31~0HdeIefgJh;Changning@31.22;Gaojing~HhIgh;Changzheng~FbHdIbcdJcdeKde2EdGb0Kf;Huajing;Huangpu;Puxi|Baoshan;Songjiang;Qingpu;Chongming;Jiading
Shantou|CN|Chenghua
Sharjah|AE|Al Majaz;Halwan
Sheffield|GB|Nether Edge;Fulwood~GcHcdIcdJd;Burngreave~GlHk
Shenyang|CN|Hushitai;Dongling~HmIm
Shenzhen|CN|Songgang~Mj0IfgJefgKefghklLefghijkMfghi;Shekou;Shajing;Nantou@22.54;Longgang@22.72~KmLhmMghiNghij1GmnHlmnIlmnJmn;Xixiang@22.59;Fuyong;Shahe@22.55;Maozhou~0IgJghKghLgMfg;Gongheyong~0HfgIefghJefghKfghLfghMghNgh;Tantou@22.75;Sanjianzai~0HcdefgIefghJfg;Houhai;Gangxia;Xili;Shajing Residential District;Shajing Town;Bao'an;Shenzhen City Centre;Lequn;Bao'an Centre;Guanlong;Shenzhenwan;Shawei;Zhuzilin;Wushipai;Luohu District|Dongguan;Huidong
Sherbrooke|CA|Rock Forest
Shibetsu|JP|Minamishibetsuchō
Shikokuchūō|JP|Kawanoechō~FnGn
Shillong|IN|Nongthymmai;Laitumkhrah
Shimada|JP|Kanaya~FhGeHefIdeJeMjNj0FfgiGf1JdKdLd|Kikugawa;Kakegawa
Shimanto|JP|Nakamura
Shisō|JP|Yamazakichō-nakabirose~GdHdIdJd0Ed|Tatsuno
Shūnan|JP|Tokuyama~CfGj
Silivri|TR|Kavaklı~HkIk0ElFklGkl|Büyükçekmece
Simferopol|UA|Stare misto
Singapore|SG|Yio Chu Kang;Yew Tee;Ulu Bedok;Toa Payoh New Town;Tiong Bahru Estate;Thomson;Tanglin;Tampines Estate;Sungai Simpang;Serangoon Garden;Serangoon;Sembawang Estate;Punggol;Paya Lebar;Matilda Estate;Marsiling;Loyang;Keat Hong Village;Kampong Pasir Ris;Kampong Loyang;Kembangan;Kallang;Hong Kah;Geylang;Bukit Timah;Bukit Merah Estate;Brickworks Estate;Boon Lay;Bishan New Town;Bukit Batok New Town;Hougang New Town;Jurong East;Jurong Town;Jurong West;Kaki Bukit Estate;MacPherson;Outram Park;Serangoon New Town;Simei New Town;Tampines New Town;Yishun New Town;Woodlands;Kangkar;Marine Parade;Ang Mo Kio New Town;Bukit Panjang New Town;Bedok New Town;Clementi Housing Estate;Pasir Ris New Town;Queenstown Estate;Telok Blangah;Choa Chu Kang New Town;Novena;Eunos;Sengkang New Town;Fajar;Saujana;Bangkit;Margaret Drive;Jelebu;Senja;Anak Bukit;Peng Siang;Teck Whye
Sivakasi|IN|Tiruttangal~El0Ek|Sattur
Skopje|MK|Saraj;Gjorče Petro;Šuto Orizare;Butel;Čair;Kisela Voda~CdeDdefEdefgFfg
Sochi|RU|Kudepsta;Khosta;Adler
Socorro|US|Socorro Mission Number 1 Colonia
Solihull|GB|Shirley~HeIefg0BiChDgEf1EeFde2Gd|Stratford-upon-Avon;Bromsgrove;Birmingham
Solingen|DE|Ohligs~0Ig|Hilden
Solna|SE|Råsunda~HgIg
Soo|JP|Sueyoshichō-ninokata~CiDkElJijkKi0HlmIkl|Miyakonojō
South Jordan|US|South Jordan Heights~FghIfghi0HeIde|West Jordan
South Portland|US|South Portland Gardens~IfiJgi0IgJhKh|Portland
Spokane Valley|US|Opportunity
Sri Jayewardenepura Kotte|LK|Pita Kotte~0GfIfg|Colombo
St. John's|CA|Central St. John's;West End@47.53~0Hf;East End|Paradise
Stockholm|SE|Vasastaden~Ih0Ji;Södermalm;Rinkeby~1Hi;Östermalm~2Hj;Kungsholmen~Ig;Hässelby Villastad;Bromma;Årsta;Tensta|Danderyd;Sundbyberg;Lidingö
Stockport|GB|Bredbury
Stuttgart|DE|Stuttgart Mühlhausen~Ji0HijIj1Ii2Jh;Stuttgart Feuerbach;Stuttgart-Ost|Fellbach;Remseck am Neckar;Kornwestheim
Subang Jaya|MY|Putra Heights~0FeGdHd1FfGegJe2FjGij;Bandar Sunway~HhijIi1Ig;Bandar Kinrara~Jh|Klang;Shah Alam;Sepang
Sugar Land|US|New Territory
Sumedang|ID|Sumedang Utara
Sumy|UA|Kovpakivskyi;Zarichnyi
Sunshine Coast|AU|Buderim;Maroochydore
Surat|IN|Amroli
Surrey|CA|Cloverdale;Fleetwood;Fraser Heights~Jh0Jg1Ji;Guildford;Newton;South Surrey~2Hc;Strawberry Hill~CfDfEfFefGe2CgDgEgFgGfHfg;Whalley;Surrey City Centre|Coquitlam;Pitt Meadows;Delta
Sydney|AU|Westmead~HiIghi;Wahroonga~FgGgHgIhJi;Surry Hills;Strathfield~Jh;Seven Hills~Hi;Saint Ives~LhNi;Ryde~GfHf;Rockdale;Quakers Hill;Mount Druitt;Mosman;Miranda;Merrylands;Mascot;Marrickville;Maroubra;Manly;Lidcombe~Ii;Lakemba;Kogarah;Kensington;Granville~Ii;Fairfield;Epping@-33.77~Ihi;Engadine~JeKefLfMg0CfghDefg;Eastwood~FghGg;Earlwood;Cronulla;Coogee;Chatswood;Castle Hill~Ii;Carlingford~FhGghHfgIg;Burwood@-33.88;Blacktown;Bexley;Baulkham Hills~GghiHij;Bankstown~DfEf;Auburn~IijJhij;Ashfield;Randwick;Dee Why;Sydney Central Business District;Kingsford;Glenmore Park~BghijCjkDdEdFcdeGcdefHcdefIcdefJcdefgKdefgLef1DeHgIg;Kellyville;Cherrybrook~GiHgiIghiJghKghLghMg;Prestons~GfghHdefIbcdefgiJcdefghiKcdefg;Glenwood;Cabramatta~Gghi;Campsie;Casula~DhijEijkFijklGgijklHijIh;Cranebrook~GdeHcdeIcdefJcdeKc;Greenacre;Greystanes;Yagoona;Punchbowl~EeFe;St Clair~CfghDefg;Hurstville;West Pennant Hills~GgHiIi|Wollongong;Blue Mountains
Syktyvkar|RU|Ezhva
Szczecin|PL|Drzetowo-Grabowo~InJn0Km;Świerczewo|Goleniów
Szeged|HU|Újszeged
São José|BR|Campinas@-27.59~FiGiHiIiJi
São Paulo|BR|Vila Mariana;Vila Maria;Tucuruvi;São Miguel@-23.49~IfJf0Igh;Santo Amaro@-23.65;Pinheiros@-23.57;Perus~HfjkIefghiJef;Parelheiros~Hf1Gn;Freguesia do Ó;Liberdade;Lapa@-23.52;Jaraguá@-23.44~Ji;Itaquera;Ipiranga;Guaianases~Gi;Campo Limpo~Ig2Gf;Brás;Bom Retiro;Ermelino Matarazzo~IghiJhiKh;Itaim Paulista~GhIiJh3Hi;São Mateus@-23.61~Fh4Fg;Sapopemba~4FhiGg;Tatuapé;Consolação;Pirituba;Limão;Jardim Paulista;Santana@-23.49;Itaim Bibi;Moema;Grajaú@-23.77~ElFlmGlmnHm1DklEkmFkGkHklIjklJjk;Artur Alvim;Anhanguera~HeJfhKfh5FfgGefgHf6Fh7Ief8Kg;Cidade Dutra;Capao Redondo~Fg9Gf2HfIfg;Casa Verde;Iguatemi~FhkGi10Fi11FjGj12FlGkHj;Sao Lucas~4Gh;Socorro@-23.69;Rio Pequeno~IfgJg;Carrao;Agua Rasa;Alto De Pinheiros;Cidade Lider;Aricanduva;Jaçanã~GiHi;Jaguara~GhHg;Lajeado@-23.53~Hi;Jabaquara;Jose Bonifacio;Cidade Ademar;Barra Funda;Belem;Brasilandia~JhKhiLi13JjKjLj;Butanta;Campo Grande@-23.67;Cangaiba~HgIhi;Cambuci@-23.56;Campo Belo@-23.63;Cursino;Mooca;Vila Prudente~Gh;Morumbi;Pedreira@-23.71~GjHj1EjkFijkGk;Mandaqui~KhLhi13JhKi;Cachoeirinha@-23.45~13JhiKhiLhi;Jardim Angela~EgGfgHfIfg9Ffgh;Pari;Vila Formosa;Vila Guilherme;Vila Jacui;Vila Matilde;Vila Medeiros~HiIi;Santa Cecilia;Parque Do Carmo;Perdizes@-23.54;Ponte Rasa;Raposo Tavares~GiJhi14HefgIf15Ie6IghJg;Sao Domingos~GgHfgIf;Se;Vila Leopoldina;Jaguare~GgHgIh;Cidade Tiradentes~DjEmFlGiHjIi12DklEjklFijkGjkHk11Ei;Bela Vista@-23.56;Jardim Helena~IjJj0IghiJghi;Jardim Sao Luis;Republica;Sacomã~HiIi16Fh1Gi;Sao Rafael~GghijHg;Vila Andrade;Vila Curuca;Bosque Saúde|Guarulhos;São Bernardo do Campo;Embu das Artes;Itaquaquecetuba;Santo André;Santana de Parnaíba;Osasco;Cajamar;Caieiras;Itapecerica da Serra;Mauá;Ribeirão Pires;Suzano;Mairiporã;Cotia;Carapicuíba;Diadema
Sōsa|JP|Yōkaichiba
Taguig|PH|Upper Bicutan~FhGgh0Ej1El2Hf|Muntinlupa;Binangonan;Pasay
Taichung|TW|Wufeng~0ElFmGm1FdGd|Nantou;Changhua
Tainan|TW|Yongkang
Taipei|TW|Neihu~CiDiKkLk0GjHjIjJjKjLjMijkNhij|New Taipei City
Taizhou|CN|Jiaojiang
Takasaki|JP|Yoshii~BhChiDiEijFijGjHj0BgCefgDefghEfghFh1Jf;Kanekomachi~FjIi2GjHijIj|Fujioka;Tomioka;Maebashi
Tallinn|EE|Pirita;Nõmme;Lasnamäe;Mustamäe;Kesklinn;Haabersti;Kristiine;Põhja-Tallinn
Tambaram|IN|Rajakilpakkam;Perunkalattu~Jefg0Id1IeJh|Srīperumbūdūr;Kavanur
Tampere|FI|Hervanta~CijDghilEhklFjklGejklHkIk0CkDjEefgijFef1ClDk;Pohjois-Hervanta~GeHeIkJk|Lempäälä;Kangasala
Tamura|JP|Funehikimachi-funehiki~JfKfNgh0KeLe1LfMfg|Motomiya;Nihommatsu
Taoyuan|TW|Bade~0GjHj;Neili|New Taipei City
Taranto|IT|Paolo VI~Hl
Tarlac City|PH|San Miguel@15.44~EcdefgjFbc0EhiFjk|Concepcion
Tashkent|UZ|Yunusobod;Chilanzar;Sergeli~DfEefFdGdHd0Eg|Yangiyŭl
Tatsuno|JP|Tatsunochō-tominaga~0HjkIklJjklmKjklm1IdJd|Himeji;Aioi
Tauá|BR|São João dos Inhamuns
Taytay|PH|San Juan@14.56~Ih
Tehran|IR|Shahrak-e Qods;Tajrīsh;Vaḩīdīyeh@35.71;Shahrak-e ‘Alā’īn;Andīsheh
Tel Aviv|IL|Jaffa
Tema|GH|Tema New Town
Tempe|US|Tempe Junction~GefHeJfIf0KfLfg|Phoenix
Teresópolis|BR|São Pedro@-22.42~Efghij0DlEkl|Cachoeiras de Macacu
The Hague|NL|Scheveningen~Jj0Ij;Ypenburg~Hi1Ghi|Wassenaar;Delft
Thiruvananthapuram|IN|Vattiyūrkāvu~Ig0GiHi1Ii;Sreekaryam;Venganoor~Jh;Kudappanakkunnu~Hi2IhJh|Vilappil;Nedumangād;Kidarakulam
Tijuana|MX|La Joya~0Fh;Las Delicias~BhChiDghEghFf;Terrazas del Valle;Villa del Prado 2da Sección~Fg0Gfg|Rosarito
Tiruchirappalli|IN|Pāppākurichchi~0Ji;Tiruverumbūr|Lalgudi
Tiruppur|IN|Andipalayam;Velampālaiyam;Chettipālaiyam@11.17;Boyampālaiyam;Nerupperichchal;Murugampālaiyam;Mannarai;Muttanampālaiyam;Vīrapāndi;Nallūr
Tlajomulco de Zúñiga|MX|San Sebastián el Grande~0IhiJij|Tlaquepaque
Tlaquepaque|MX|Santa Anita~0GghHgIghJg1JhKghiLghiMgh|Tlajomulco de Zúñiga;Zapopan
Tokai|JP|Funaishikawa~DkEijJm0FfgGf|Hitachi-Naka
Tokyo|JP|Toyosu~CkDk;Takanawa;Sumida;Ōji;Ogikubo;Nishinippori;Nishiarai~Ig;Minami-aoyama;Komagome;Kanamachi~0IiJi1Jh;Kamata~Fij;Itabashi;Ōkubo;Higashigotanda;Tōyō;Den’enchōfu~EhFh2DfgEfg3FfgGfgh;Asakusa;Asagaya-minami;Aoto;Akasaka;Kachidoki;Ikebukuro;Katsushika;Kita;Ōta@35.56~Gef2Fef;Nukui;Ōizumi-gakuenchō~4HgIg5Ih;Ōizumimachi~Ii5Ih;Hikarigaoka;Sakuradai;Sekimachi-minami~Gg;Akatsuka;Narimasu~HgIh;Takashimadaira~Igi6IhJgh;Hasune~Ih;Ukima~6Ig7Ih;Toshima;Nagasaki@35.73;Sugamo;Yotsuya;Saginomiya;Sasazuka;Kamiigusa;Shimoigusa;Eifuku;Wakabayashi;Yōga~3FgGfg;Nakanobu;Ebara;Ikegami~FfgGf;Nakano@35.70;Minami-ōi~Gn;Togoshi;Shimo’ochiai;Ōtsuka;Igusa;Asagayakita;Yoyogi;Ebisu;Funabori;Ichinoe~8GijHj;Hirai;Horikiri;Ōjima;Arakawa;Machiya;Sendagi;Toneri~GgHi7HghIh;Ōgi;Takenotsuka~Ih9Ii;Aoi~Ji;Adachi;Kamiya~Ji;Edogawe;Chiyoda;Setagaya;Shinjuku;Akihabara;Taito;Meguro;Shibuya;Chūō@35.67;Minato City|Misato;Yashio;Yokohama;Kawasaki;Niiza;Asaka;Toda;Kawaguchi;Ichikawa;Sōka
Toluca|MX|Santa María Totoltepec~0Gh1Gi;San José Guadalupe Otzacatipan~2Ij|Metepec;San Mateo Atenco;Lerma de Villada
Toride|JP|Fujishiro~Hi0GiIiJh1Jeg|Ryūgasaki;Tsukubamirai
Toronto|CA|Agincourt North;Bayview Village;Bendale;Cliffcrest;Dorset Park;Humbermede~IghJg;Etobicoke~EghFfghGfg;Flemingdon Park;Henry Farm;Hillcrest Village~0HfgIghJg;Kennedy Park;Malvern~JhKi;Milliken~HghIfghiJfg;Mimico~EfFfgGf;Oakwood Village;Rouge~IiJi1HjkIjkJj;Scarborough Village;Steeles~IhJh0IgJfgKg;Tam O'Shanter-Sullivan;The Beaches;West Hill;Weston;Woburn;Moss Park;High Park North;Little Portugal;Niagara;Trinity-Bellwoods;Morningside;Eglinton East;Pleasant View;Willowdale;York University Heights~Jhi;Parkwoods-Donalda;South Parkdale;South Riverdale;North St.James Town;Waterfront Communities-The Island;West Humber-Clairville~GeHdeIdef2EefFefgGfgHfg;Banbury-Don Mills;Birchcliffe-Cliffside;Islington-City Centre West~EgFfgGg;Mount Pleasant West;Eringate-Centennial-West Deane~GefgHefIgJg2HdIdefJef;Dovercourt-Wallace Emerson-Junction;Edenbridge-Humber Valley;Newtonbrook East~0Ih;Newtonbrook West~HgIg;L'Amoreaux;Taylor-Massey;Lansing-Westgate;Lawrence Park South;Leaside-Bennington;Mount Olive-Silverstone-Jamestown~HdefIdeJghiKghiLhiMh3IfJcdeKde4IgJfKfLefgMfg;Mount Pleasant East;Willowdale West;Black Creek~IfghJfghiKfg;Rockcliffe-Smythe;Rosedale-Moore Park;Stonegate-Queensway;Danforth East York;St. Andrew-Windfields;Annex;Thorncliffe Park;Victoria Village;Wexford/Maryvale;Westminster-Branson~IfghJg;Willowdale East;Willowridge-Martingrove-Richview;Church-Yonge Corridor;Brookhaven-Amesbury;O'Connor-Parkview;Kensington-Chinatown;Bay Street Corridor;Agincourt South-Malvern West;East End-Danforth;Englemount-Lawrence;Bedford Park-Nortown;Bathurst Manor;Clanton Park;Clairlea-Birchmount;Don Valley Village;Downsview-Roding-CFB;Glenfield-Jane Heights;High Park-Swansea;Kingsview Village-The Westway|Markham;Pickering;Mississauga;Brampton;Vaughan
Townsville|AU|Kirwan
Toyama|JP|Yatsuomachi-higashikumisaka~DdGdHdId0Ed1Ke|Nanto;Tonami
Toyokawa|JP|Kozakai-chō~FfgGdfghHiIe0EeFdeGe|Toyohashi
Trois-Rivières|CA|Sainte-Catherine@46.32
Tsubame|JP|Yoshida-kasugachō~0Cfg1Icdg|Nagaoka;Niigata
Tsuchiura|JP|Naka@36.05~FhGeHfIg0FefGfHg1Fg|Tsukuba;Ushiku
Tsugaru|JP|Shimokizukuri~IjJjKjLjMj
Tsu|JP|Hisai-motomachi~CefgDefghEfghiFghijk;Kawage~GklmHeijklmIhijklJhi0HfghIfgJg|Suzuka
Tula|RU|Kosaya Gora
Turin|IT|Vanchiglia;Borgo San Paolo;Nizza Millefonti~Gij;Lingotto;Crocetta;Santa Rita;Mirafiori Sud~FhGhi0Fg1Gg;Cenisia;Pozzo Strada~Gg;San Donato;Parella~Jf2IfgJg;Madonna di Campagna;Lucento;Vallette~2GgHfg;Barriera di Milano;Aurora;San Salvario;Mirafiori Nord;Filadelfia;Barriera di Lanzo;Città Giardino~Hh;Porta Palazzo;Vanchiglietta;Circoiscrizione I;Circoiscrizione II;Circoiscrizione III~Gg;Circoiscrizione IV~2Hg;Circoiscrizione V;Circoiscrizione VI~3Ij;Circoiscrizione VII;Circoiscrizione VIII~Gijk;Polo Nord;Centro;Barriera di Orbassano|Nichelino;Orbassano;Collegno;Settimo Torinese
Tustin|US|Tustin Legacy~GghHhiIf0Gf1HefIg2Hg|Costa Mesa;Santa Ana;Irvine
Uda|JP|Haibara-akanedai~KfLgMg0HeIe1Mi|Sakurai;Nara
Udupi|IN|Malpe
Ueda|JP|Kamimaruko~GkHjIj0BiCjkDkEkFk|Saku
Uki|JP|Matsubase~Icdefghi0Il|Kumamoto
Ulanqab|CN|Jining@41.03
Ulm|DE|Eselsberg
Uppsala|SE|Gamla Uppsala
Uruma|JP|Ishikawa@26.42~0FgGg;Katsuren-haebaru~Hf1DgEg0FgGfg;Gushikawa|Okinawa;Nakagusuku
Utrecht|NL|Leidsche Rijn
Valdivia|CL|Las Animas
Valenzuela|PH|Malanday@14.72/120.96
Vancouver|CA|Arbutus Ridge;Grandview-Woodlands~Ihi;Hastings-Sunrise~GiIghJhKi0Hi1IijJijKj;Kensington-Cedar Cottage;Killarney~Fi;Kitsilano;Mount Pleasant;Renfrew-Collingwood~Hi;Victoria-Fraserview~EiFhijGhij2Ej;West End@49.28;Downtown Vancouver;Chinatown;Fairview;Dunbar-Southlands~EefghFefgh;Marpole~GfghiHf;Sunset~Fhi;Riley Park;South Granville;Downtown Eastside~Ih;University Endowment Lands~DfgEfghLg;East Hastings;Renfrew Heights~HiIi;Mt Pleasant|Burnaby;North Vancouver;Richmond
Vantaa|FI|Myyrmäki~GefgHdefIdJc0Gh1IeJdefKe|Helsinki;Espoo
Varna|BG|Asparuhovo
Vaughan|CA|Thornhill~Jghi0Gh1HiIhijJj|Toronto;Markham
Vellore|IN|Kātpādi;Thorapadi;Kangeyanallur;Kalinjur;Allapuram
Venlo|NL|Blerick
Victoria|CA|Victoria-Downtown~Hj
Vienna|AT|Döbling~HefIefg;Simmering;Ottakring;Meidling;Innere Stadt;Penzing~KfgLf;Hietzing;Hernals~JefgKef;Fünfhaus;Floridsdorf;Essling;Aspern;Favoriten;Donaustadt;Währing;Landstraße;Margareten;Mariahilf;Neubau;Josefstadt;Alsergrund;Brigittenau
Vijayawada|IN|Rāmavarappādu~LkMk0KkMj|Gannavaram
Vila Nova de Gaia|PT|Vilar de Andorinho~Hj0Cj1FklGk;Santo Ovídio;Oliveira do Douro~Gj1Hi;Canidelo|Feira;Gondomar
Vilnius|LT|Fabijoniškės;Naujoji Vilnia;Antakalnis;Naujininkai;Karoliniškės;Pašilaičiai;Pilaitė;Justiniškės;Šeškinė;Lazdynai;Vilkpėdė;Naujamiestis
Vinh|VN|Yên Vinh;Bến Thủy
Vinnytsya|UA|Vyshenka
Visakhapatnam|IN|Vepagunta~FdGbcdHbcdIbcd0Jc;Rasapūdipalem;Gajuwaka|Anakapalle
Voronezh|RU|Pridonskoy
Wakayama|JP|Minato~Ecd0DfgEe|Kainan
Wanzhou|CN|Xintian@30.70;Wuqiao;Wanxian;Shahe@30.83;Tiancheng;Zhoujiaba;Taibai;Zhonggulou;Jiuchi;Pailou;Chenjiaba;Bai’anba;Shuanghekou;Gaofeng@30.71
Warrington|GB|Great Sankey~Jf0HfIef|St Helens
Warsaw|PL|Żoliborz;Wola;Włochy;Wesoła~GiHiJg0IghiJhi;Wawer;Ursus;Targówek;Śródmieście@52.23;Rembertów~IiJi;Ochota;Mokotów;Kabaty;Bielany;Białołeka;Bemowo;Ursynów;Praga Północ;Praga Południe|Zielonka
Washington|US|Adams Morgan;Brightwood;Capitol Hill;Columbia Heights@38.93;Dupont Circle;Foggy Bottom;Mount Pleasant@38.93;Park View;Petworth;Pleasant Plains;Shaw;Capitol Riverfront;Central 14th Street / Spring Road;Downtown DC;Golden Triangle;H Street NE;Kennedy Street;Mount Vernon Triangle;NoMa;Northwest One;Southwest Waterfront
Watford|GB|North Watford~Ji0Jh|St Albans
Wellington|NZ|Karori
Whitby|CA|Brooklin~GekHdeklIdejklmJjklKdjklLkl0FefJcde1Lij|Pickering;Oshawa
Wiesbaden|DE|Dotzheim;Biebrich~FhGg0Gf|Mainz
Windhoek|NA|Katutura
Winnipeg|CA|St. Boniface;Transcona;Fort Garry;St. James-Assiniboia East;Assiniboine South;Seven Oaks;Inkster;Point Douglas;River East;St. Vital;River Heights;Downtown Winnipeg
Winterthur|CH|Stadt Winterthur (Kreis 1);Seen (Kreis 3);Oberwinterthur (Kreis 2)
Wollongong|AU|Wollongong city centre
Wrocław|PL|Gajowice;Gądów-Popowice Południowe;Pilczyce-Kozanów-Popowice Północne;Gaj;Huby;Krzyki-Partynice;Osiedle Powstańców Śląskich;Przedmieście Oławskie;Karłowice-Różanka;Psie Pole Zawidawie;Szczepin;Biskupin-Sępolno-Dąbie-Bartoszowice;Nadodrze;Ołbin;Osiedle Kosmonautów;Rejon placu Grunwaldzkiego;Rejon ulicy Traugutta;Kozanów;Rejon placu Świętego Macieja;Różanka-Polanka;Śródmieście@51.11;Psie Pole
Wuhan|CN|Wuchang@30.54;Caidian~HcIcJc;Pánlóngchéng Jīngjì Kāifāqū~JlmKijklLfghijkldeMefghijkNghi
Xuzhou|CN|Damiao@34.26~0DfghijkEghijkFhijkGijHj1EefFefgGfghHfghiIhi;Dahuangshan~1GghHfghijIfghijJefghijKfghijLg;Yunlong@34.25~0Eg1FkGk|Tongshan;Jiawang
Yamaguchi|JP|Ogōri-shimogō~FkGlKeLdeMe0FcdGcdeHbcdeIcdeJcdeKd|Ube
Yamato|JP|Minamirinkan~Ij0Hg1Igh|Zama;Sagamihara
Yangon|MM|Ywar Ma West;Shwe Lin Ban;Pazundaung;Mingaladon;Kyimyindine;Insein;Botataung;Ahlone;Ah Lel;Shan Chaung;Oke Kan;Nyaung;Pawgan;Sinngu;Setsan;Set Ka Lay;Myenigon;Hlaingthaya;Pauk Kone;Min Ga Lar Don Zay;Pyan Lel Nay Yar Cha Htar Ye;Kan Nar Middle;Myo Thit Ka;Kyo Kone East;Saw Bwar Gyi Kone;Taung Thu Kone;Ywar Ma East;Aung San;Da Nyin Kone;Sangyoung;Mingala Tangnyunt
Yantai|CN|Ninghai@37.38;Qingyang@37.50
Yasuj|IR|Mādavān
Yavatmāl|IN|Vadgaon
Yerevan|AM|Davtashen;Avan;Erebuni;Nor Nork;Ajapnyak;Kanaker-Zeytun;Malatia-Sebastia;Kentron;Shengavit;Arabkir
Yokohama|JP|Isogo;Aobadai~FfGfHf0Jf1Jg;Azamino~1HjkIfgijJgh;Sugita~Fj|Machida;Kawasaki
Yokosuka|JP|Kurihama~CiDhiEfgFeflmGlmHlm0EklFk|Futtsu
Yongchuan|CN|Shenglilu;Nandajie;Zhuhai@29.37
Yongzhou|CN|Lengshuitan
Yoshinogawa|JP|Kamojimachō-jōgejima~HfIghJghKg0IiJiKhiLhi|Awa
Zagreb|HR|Sesvete~DiEghi;Centar
Zapopan|MX|San Francisco Tesistán
Zaporizhzhya|UA|Kosmichnyi
Zaragoza|ES|Delicias@41.65;Almozara;Montecanal;Oliver-Valdefierro
Zhongshan|CN|Shiqi
Zhoushan|CN|Shenjiamen
Zhytomyr|UA|Bohuniya;Korolyov
Zürich|CH|Zürich (Kreis 11) / Seebach~0Ih;Zürich (Kreis 11) / Oerlikon;Zürich (Kreis 10) / Höngg;Zürich (Kreis 4) / Aussersihl;Zürich (Kreis 10) / Wipkingen;Zürich (Kreis 11) / Affoltern;Zürich (Kreis 2) / Wollishofen~Gh;Zürich (Kreis 3) / Sihlfeld;Zürich (Kreis 6) / Unterstrass;Zürich (Kreis 9) / Albisrieden;Zürich (Kreis 9) / Altstetten;Zürich (Kreis 12)~Gi;Zürich (Kreis 3);Zürich (Kreis 11);Zürich (Kreis 9);Zürich (Kreis 10);Zürich (Kreis 2)~Gh;Zürich (Kreis 8);Zürich (Kreis 7)~Hi;Zürich (Kreis 6)|Kloten
|AE|Al Shamkhah City~0Je|Abu Dhabi
|AR|Villa Allende~0GmHlm;Palpalá~1An;Granadero Baigorria~2Ee|Córdoba;San Salvador de Jujuy;Rosario
|AT|Schwechat~0Gk|Vienna
|BD|Tungi~0Fh|Dhaka
|BE|Vilvoorde~0Gi;Kortenberg~0If|Zaventem
|BH|Al Muharraq~0HjIi|Manama
|BO|Santa Cruz de la Sierra~0Ok|Warnes
|BR|Indaiatuba~0Mk;Duque de Caxias~1Gk;Canoas~2Di;Cachoeirinha@-29.95~2Fd;Lauro de Freitas~3Gh;Park Way~4Ji|Campinas;Rio de Janeiro;Porto Alegre;Salvador;Brasília
|BS|Killarney~0Gef|Nassau
|BW|Mmopone~0Ijk|Gaborone
|BY|Smaliavičy~0Afg|Minsk
|CA|Côte-Saint-Luc~0Hf;Dorval~0Ighi;Tecumseh~1Ff;L'Ancienne-Lorette~2Gf;Lower Sackville~3MoNo|Montréal;Windsor;Québec;Halifax
|CH|Opfikon~0Ig|Kloten
|CN|Changji~0BnCno;Jinnan~1Og;Tantou@26.03~2BklCl;Huangshi~3Oh;Xinle~4Dh;Sujiatun~5Gn;Shunyi~6DgEfgFefgGef;Wangjia~7Ff|Ürümqi;Tianjin;Fuzhou;E’zhou;Shijiazhuang;Shenyang;Beijing;Chongqing
|CO|Soledad~0Fg;Palmira~1Ic;Malambo~0Jh;Funza~2GklHk|Barranquilla;Cali;Bogotá
|CU|Cacocum~0JhiKiLi|Holguín
|DE|Stuhr~0Ii;Rösrath~1Ffg;Meerbusch~2Jj;Hattersheim~3Fij;Mörfelden-Walldorf~3IfgJfgh|Bremen;Köln;Düsseldorf;Frankfurt am Main
|DK|Nørresundby~0Jf|Aalborg
|DZ|En Nedjma~0Gg;El Khroub~1He;El Hadjar~2Il;Ali Mendjeli~1Ik|Es Senia;Constantine;Annaba
|EG|Al Minshāh~0Ad;Al Bayāḑīyah~1Hk|Sohag;Luxor
|ES|Torremolinos~0Li;Tías~1Gj;Marratxí~2Dh;Arrecife~1Ge;Alhaurín de la Torre~0Ijk;Alcalá de Guadaira~3Mf;Viladecans~4Gk;Utebo~5EfgFefg;San Sebastián de los Reyes~6FjGj|Málaga;San Bartolomé;Palma;Sevilla;El Prat de Llobregat;Zaragoza;Madrid
|FR|Villepinte~0JhiKi;Villeneuve-le-Roi~1Gfg;Saint-Médard-en-Jalles~2Eh;Orly~1Gg;Mitry-Mory~0IfghJfg;Le Blanc-Mesnil~1Ig;Lattes~3Ij;Goussainville~0GjHijk;Gonesse~1Fh;Garges-lès-Gonesse~1Hj;Fresnes~1Fi;Cournon-d'Auvergne~4Kg;Colomiers~5HjIi;Chilly-Mazarin~1Ij;Athis-Mons~1Igh|Tremblay-en-France;Paris;Mérignac;Mauguio;Clermont-Ferrand;Blagnac
|GB|Wilmslow~0IgJg;Renfrew~1Hf;Paisley~1Jh;Long Eaton~2Def;Erskine~1Fh;Hale@53.38~0GjHj|Manchester;Glasgow;Nottingham
|GH|Savelugu~0Df|Tamale
|GR|Peraía~0Ij|Thessaloníki
|GU|Tamuning-Tumon-Harmon Village~0Hi;Tamuning~0Hi|Hagåtña
|ID|Maros~0Dg;Gedangan~1Ikl;Tuban@-8.74~2Hg|Makassar;Surabaya;Kuta
|IE|Swords~0Fg|Dublin
|IL|Yehud Monosson~0Fh;Or Yehuda~0Gi;Lod~0Jh;Shoham~0Gf;Yehud-Monosson~0FiGhi|Tel Aviv
|IN|Vagholi~0He;Panvel~1Hefg;North Guwāhāti~2Ca;Madhyamgram~3Fh;Dam Dam~3IiJi;Badgām~4FklGjk;Zerakpur~5Ig;Nildoh~6Gk;Nangli~7IdJd;Ellakkudi~8Ff;Navalpattu~8Ie|Pune;Navi Mumbai;Guwahati;Kolkata;Srinagar;Chandigarh;Nagpur;Amritsar;Tiruchirappalli
|IQ|Kufa~0Dfg;Abū Ghurayb~1EjkFjGij|Najaf;Baghdad
|IT|San Donato Milanese~0Jh;Riccione~1Jf|Segrate;Rimini
|JP|Tomigusuku~0Hf;Kanda~1Kj;Chatan~2IghJgh;Tomisato~3IjJijKj;Hokota~4Jc;Yomitan~2Eh;Shime~5Hf|Naha;Kitakyushu;Okinawa;Narita;Omitama;Fukuoka
|KH|Kandoeng~0Lm|Phnom Penh
|KR|Bucheon-si~0KiLi;Kimhae~1EkFk;Jungpyong~2Dd|Seoul;Busan;Cheongju-si
|KZ|Otegen Batyra~0Dh;Akkol’~1Jh|Almaty;Kokshetau
|LK|Valvedditturai~0Gc|Jaffna
|LY|Tājūrā’~0Ie|Tripoli
|MA|Ad Darwa~0Gf;Salé Al Jadida~1Jg;Méchouar-Kasba~2Hf|Zawyat an Nwaçer;Salé;Marrakesh
|ML|Sirakoro Méguétana~0FfGg|Bamako
|MM|Lewe~0GmHm|Nay Pyi Taw
|MN|Zuunmod~0Ebcd|Ulan Bator
|MT|Qormi~0Gi|Valletta
|MX|Los Reyes Acozac~0EefFefghGfg;Valente Diaz~1Fi;Santa María Ajoloapan~0Gfg;San Pedro Totoltepec~2Ih;Ojo de Agua~0Kgh;Mezcales~3Ej;Ixtapa~3Ff;Juan Aldama@28.84~4Aef;Hacienda Santa Fe~5Hk;Las Pintitas~5FgGgh;Tecámac de Felipe Villanueva~0IfgJgh|Zumpango;Veracruz;Toluca;Puerto Vallarta;Chihuahua;Tlajomulco de Zúñiga
|MY|Bandar Baru Salak Tinggi~0Eg|Sepang
|NG|Oshodi~0HgIg;Ikeja~0FgGg;Akowonjo~0Gh|Lagos
|NL|Hoofddorp~0GkHjIj;Best~1DhEh;Badhoevedorp~0EgFfghGf;Amstelveen~0Hf|Amsterdam;Eindhoven
|NP|Madhyapur Thimi~0If|Kathmandu
|OM|Bawshar~0IbcJb;Seeb~0DlmEm|Muscat
|PE|Cerro Colorado~0Gi;Carmen De La Legua Reynoso~1Jgh|Arequipa;Callao
|PH|Paranaque City~0Ih|Pasay
|PK|Samungli~0HiIh|Quetta
|PL|Radzionków~0Lno;Piekary Śląskie~0Mmn|Katowice
|PT|Leça do Bailio~0If|Maia
|PY|Mariano Roque Alonso~0EiFi|Asunción
|RU|Zelenogradsk~0Dk;Lobnya~1Efg;Gorodishche~2Gcd;Dolgoprudnyy~1IeJef;Annino@55.58/37.26~3Ih;Vnukovo~3Gg|Kaliningrad;Khimki;Volgograd;Moscow
|SA|Sulţānah~0Ln;Khobar~1Hf|Madinah;Dhahran
|SE|Mölnlycke~0Im;Lerum~0Bi|Gothenburg
|SY|Jaramānā~0Co;Babīlā~0Co|Damascus
|TH|Sattahip~0Hm|Ban Chang
|TN|Sukrah~0FgGg;Aryanah~0Gj|Tunis
|TR|Hilvan~0Af;Akyurt~1FdGdeHe;Sarigerme~2GkHk|Şanlıurfa;Çubuk;Dalaman
|TW|Buzi~0JkKjk;Xizhou~0FeGefHe|Taichung
|US|Mountain Brook~0KhLi;Brent~1Hj;Brownsville@25.82~2Ffg;Dania Beach~3IhJh;East Pensacola Heights~1Jg;Egypt Lake-Leto~4EfgFfg;Ferry Pass~1Fi;Meadow Woods~5HkIjklJjklKjkl;Palm Springs@26.64~6JhKh;Safety Harbor~7Dh;San Carlos Park~8Lj;Town 'n' Country~4FjGj;East Point~9EhFhi;Forest Park@33.62~9HeIf;Pooler~10Ijk;Riverdale~9Kg;Avon@39.76~11Flm;Plainfield@39.70~11HlmIlm;Shively~12Gk;Ferndale@39.18~13GfgHg;Glassmanor~14If;Glen Burnie~13Hf;Hanover@39.19~13Gj;Severn~13Jh;Gladstone~15Ma;Southaven~16IiJiKijLj;Kernersville~17FnGn;Whitehall~18Jgh;Moore~19JbcKc;Mustang~19GmHmIm;Owasso~20DfgEg;Hanahan~21FfgGg;Brentwood@36.03~22Ll;Aldine~23IjkJijkKijLi;Humble~23EeFefGdeHcde;Live Oak@29.57~24Fab;South Houston~23Gf;Spring~23Dk;University Park@32.85~25He;Alexandria@38.80~14Jh;Highland Springs~26EhiFh;Enfield~27Fd;Windsor@41.85~27Mf;Council Bluffs~28Kf;West Des Moines~29EjFij;Bensenville~30HijIijJij;Des Plaines~30Ffg;Elk Grove Village~30Gj;Franklin Park~30IgJgh;Park Ridge~30FgGf;Chelsea~31Gi;Winthrop~31GgHg;Forest Hills@42.96~32CgDg;Kentwood~32Hm;Taylor@42.24~33Ff;Richfield~34GjkHk;Elizabeth~35IjJj;Hillside@40.70/-74.23~35Hj;Cicero@43.18~36Dhi;Latham~37Hf;Berea~38Jh;Brook Park~38Hf;Fairview Park~38FhGh;Gahanna~18Ggh;Cudahy@42.96~39Gfg;Drexel Heights~40FlmGl;Alameda~41EiFi;Clovis@36.83~42Eg;El Segundo~43Jh;Highland@34.13~44Ff;Lakewood@33.85~45Fg;Loma Linda~44Ji;Rancho Cucamonga~46Eh;Rio Linda~47GbcHbc;San Leandro~41GefHef;Santa Clara~48Ii;West Sacramento~47Nef;Aurora@39.73~49NlmnoOlmno;Brighton@39.99~49AlmnoBmnoCmn;Cimarron Hills~50Egh;South Valley~51Ik;Paradise@36.10~52GghHg;Sparks~53FgGg;North Salt Lake~54EdeFde;West Valley City~54Mh;Burien~55Hj;Orchards~56Dg;Tukwila~55Hf;Vancouver~56DkEjk;Gates-North Gates~57Fi;Security-Widefield~50JhiKhi|Birmingham;Pensacola;Miami;Fort Lauderdale;Tampa;Orlando;West Palm Beach;Pinellas Park;Fort Myers;Atlanta;Savannah;Indianapolis;Louisville;Baltimore;Washington;Kansas City;Memphis;Greensboro;Columbus;Oklahoma City;Tulsa;North Charleston;Nashville;Houston;San Antonio;Dallas;Richmond;Hartford;Omaha;Des Moines;Chicago;Boston;Grand Rapids;Romulus;Minneapolis;Newark;Syracuse;Albany;Cleveland;Milwaukee;Tucson;Oakland;Fresno;Los Angeles;San Bernardino;Long Beach;Ontario;Sacramento;San Jose;Denver;Colorado Springs;Albuquerque;Las Vegas;Reno;Salt Lake City;SeaTac;Portland;Rochester
|UZ|Bektemir~0Kf|Tashkent
|VE|Catia La Mar~0Hj|Maiquetía
|VN|Sóc Sơn~0Ff;Quang Minh~0Jij|Hanoi
|YE|Ghayl Bā Wazīr~0AghBij|Mukalla
|ZA|White River~0Em;Tongaat~1Fh;Kuils River~2FcGc;Tekwane~0Mf|Mbombela;Durban;Cape Town
|ZW|Epworth~0Fe|Harare
Århus|DK|Viby
Évosmos|GR|Elefthério - Kordelió~0Kcd|Chalkidóna
Āsansol|IN|Jāmuria~DghEhi
İnegol|TR|Akhisar@40.12~HcIcJcdKcdmLdeklMjk
İskenderun|TR|Denizciler~ElmFm
İzmir|TR|Küçükçiğli;Konak;Karşıyaka;Çiğli~Kjkl;Bornova~KfLefgMfg;Balatçık~HdeIbcdefgJcdefghijkKcdef;Karabağlar;Ataşehir@38.49;Bostanlı;Şemikler;Evka-Üç~GlHlIlJl0Kl|Kemalpaşa
Ōamishirasato|JP|Ōami~FefGeHbJcKcg0FbGbcdHcIbc1KdefLde2Lfg|Ichihara;Chiba;Yachimata
Ōita|JP|Tsurusaki~Mfg
Ōsaki|JP|Furukawa@38.57
Ōshū|JP|Mizusawa~IcdeJf
Ḩawallī|KW|Bayān~Ih;Ar Rumaythīyah~Ig;Salwá
`;
