/**
 * Books, Bourbon & Beer — backend for a Google Sheet (geogeniuses.win/bookclub).
 *
 * Tabs (the "setup" function creates them the first time):
 *   Members   — one name per row, IN HOSTING ORDER. The app suggests whoever comes after the last host.
 *   Emeritus  — former members. They can see everything, enter prescores and be scored, but don't schedule or host.
 *   History   — every meeting: number, year, month, book, author, host, whiskey (optional). Seeded with meetings I–CV.
 *               The app adds a row when a host locks in a date.
 *   Scores    — final 0–100 scores by meeting number. Seeded with the scores from XXXV on.
 *   Prescores — 0–100 scores going in, before the discussion. Seeded from LXIII on.
 *               For meetings set up in the app they stay hidden until someone certifies them at the meeting.
 *   Reveals   — written by the app: which meetings' prescores have been certified and revealed.
 *   Meetings  — written by the app: upcoming meetings, the nights offered, the locked-in date.
 *   Responses — written by the app: one row per person per meeting with their answers.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
 * Paste the web app URL (ends in /exec) into bookclub/config.js.
 */

var MEMBERS = 'Members', EMERITUS = 'Emeritus', HISTORY = 'History', SCORES = 'Scores', PRESCORES = 'Prescores', REVEALS = 'Reveals', MEETINGS = 'Meetings', RESPONSES = 'Responses';
var START_MEMBERS = ['Szymon', 'Chris', 'Jof', 'Pete', 'Joe', 'Dana', 'John', 'Brian'];
var START_EMERITUS = ['Chewy', 'James', 'Jess', 'Josh', 'Pat'];
var HISTORY_HEADERS = ['#', 'Year', 'Month', 'Book', 'Author', 'Host', 'Meeting ID', 'Whiskey'];
var SCORE_HEADERS = ['#', 'Name', 'Score', 'Updated'];
var PRESCORE_HEADERS = ['#', 'Name', 'Prescore', 'Updated'];
var REVEAL_HEADERS = ['#', 'Revealed at', 'By'];
var MEETING_HEADERS = ['ID', 'Host', 'Book', 'Author', 'Time', 'Notes', 'Dates offered', 'Locked date', 'Status', 'Created', 'Updated', 'Whiskey'];
var RESPONSE_HEADERS = ['Meeting ID', 'Name', 'Answers', 'Note', 'Updated'];
var ANSWERS = { yes: 1, maybe: 1, no: 1 };

// From the old "Books and Bourbon" sheet: history [#, year, month, book, author, host]; scores and prescores [#, name, score].
var SEED = {"history":[[1,2015,8,"Three-Body Problem","Cixin Liu","Szymon"],[2,2015,10,"Tenth of December","George Saunders","Chris"],[3,2015,11,"Dark Visions","Stephen King, Dan Simmons, George RR Martin","Jess"],[4,2015,12,"The Gone-Away World","Nick Harkaway","James"],[5,2016,1,"Empire of Deception","Dean Jobb","Jof"],[6,2016,3,"The Secret History","Donna Tart","Chewy"],[7,2016,4,"The Sisters Brothers","Patrick DeWitt","Pete"],[8,2016,5,"The Thousand Autumns of Jacob DeZoet","David Mitchell","Szymon"],[9,2016,6,"The Astonishing Life of Octavian Nothing","M.T. Anderson","Chris"],[10,2016,8,"The Girl on the Train","Paula Hawkins","Jess"],[11,2016,9,"The First Fifteen Lives of Harry August","Claire North","James"],[12,2016,10,"Scoop","Evelyn Waugh","Chewy"],[13,2017,11,"Ballad of the Whiskey Robber","Julian Rubinstein","Jof"],[14,2017,1,"The Underground Railroad","Colson Whitehead","Pete"],[15,2017,2,"The Hike","Drew Magary","Szymon"],[16,2017,3,"The Lone Ranger and Tonto Fistfight in Heaven","Sherman Alexie","Chris"],[17,2017,4,"Blue Light Yokohama","Nicolas Obregon","Jess"],[18,2017,5,"Three Clocks","James Thurbur","James"],[19,2017,6,"Darktown","Thomas Muller","Jof"],[20,2017,7,"The Luminaries","Eleanor Catton","Pete"],[21,2017,9,"Blind Assassin","Margaret Atwood","Josh"],[22,2017,10,"Behind the Beautiful Forevers","Katherine Boo","John"],[23,2017,11,"Remains of the Day","Kazuo Ishiguro","Szymon"],[24,2017,12,"Wild Sheep Chase","Haruki Murakami","James"],[25,2018,1,"Dead Mountain","Donnie Eichar","Chris"],[26,2018,2,"The Harbor","Ernest Poole","Pete"],[27,2018,5,"The Passage","Justin Cronin","Josh"],[28,2018,6,"Killers of the Flower Moon","David Gann","John"],[29,2018,7,"Little Fires Everywhere","Celeste Ng","Jof"],[30,2018,7,"Human Stain","Philip Roth","Pat"],[31,2018,8,"The Adjacent","Christopher Priest","Szymon"],[32,2018,9,"Challenger Deep","Neal Shusterman","Chris"],[33,2018,10,"Boomer1: A Novel","Daniel Torday","Jof"],[34,2018,12,"There There","Tommy Orange","Pete"],[35,2019,2,"Murder of Roger Ackroyd","Agatha Christie","John"],[36,2019,3,"White Teeth","Zadie Smith","Pat"],[37,2019,4,"The Friend","Sigrid Nunez","Szymon"],[38,2019,6,"American War","Omar el Akkad","Josh"],[39,2019,7,"Sabrina","Nick Drnaso","Chris"],[40,2019,8,"Conversations with Friends","Sally Rooney","Jof"],[41,2019,9,"Trail of Lightning","Rebecca Roanhorse","Pete"],[42,2019,10,"Life and Death in Rikers Island","Homer Venters","John"],[43,2019,11,"Fleishman Is In Trouble","Taffy Brodesser-Akner","Pat"],[44,2019,12,"Drive Your Plow Over the Bones of the Dead","Olga Tokarczuk","Szymon"],[45,2020,2,"Vernon God Little","DBC Pierre","Chris"],[46,2020,3,"Duluth","Gore Vidal","Josh"],[47,2020,4,"The Wall","John Lanchester","Jof"],[48,2020,5,"Hystopia","David Means","Pete"],[49,2020,6,"Who Censored Roger Rabbit?","Gary K. Wolf","John"],[50,2020,7,"Annie John","Jamaica Kincaid","Pat"],[51,2020,9,"Redshirts","John Scalzi","Szymon"],[52,2020,10,"Jagannath","Karin Tidbeck","Chris"],[53,2020,11,"Red at the Bone","Jacqueline Woodson","Jof"],[54,2020,12,"Then We Came to the End","Joshua Ferris","Pete"],[55,2021,1,"The Once and Future Witches","Alix E. Harrow","Josh"],[56,2021,2,"The Only Good Indians","Stephen Graham Jones","John"],[57,2021,3,"The City We Became","N.K. Jemisin","Chewy"],[58,2021,5,"Cleopatra","Stacy Schiff","Pat"],[59,2021,6,"Interior Chinatown","Charles Yu","Szymon"],[60,2021,7,"Anxious People","Frederik Backman","Jof"],[61,2021,8,"The Book of Strange New Things","Michael Faber","Chris"],[62,2021,9,"Klara and the Sun","Kazuo Ishiguro","Pete"],[63,2021,10,"Reprieve","James Han Mattson","Josh"],[64,2021,11,"Cairo Circles","Doma Mahmoud","John"],[65,2022,1,"Children of Chicago","Cynthia Pelayo","Brian"],[66,2022,2,"Piranesi","Susanna Clark","Szymon"],[67,2022,4,"Grasshopper Jungle","Andrew Smith","Chris"],[68,2022,5,"American Delirium","Benita Gonzalez","Jof"],[69,2022,7,"Paddy Clarke Ha Ha Ha","Roddy Doyle","Pete"],[70,2022,8,"Magic Fish","Trung Le Nguyen","John"],[71,2022,11,"Orphan Masters Son","Adam Johnson","Josh"],[72,2022,12,"Johnny Got His Gun","Dalton Trumbo","Brian"],[73,2023,1,"Seven Moons","Shehan Karunatilaka","Szymon"],[74,2023,3,"Four fingers of death","Rick Moody","Chris"],[75,2023,4,"The Cold Hard Light","Christopher Amenta","Jof"],[76,2023,6,"Midas Alley","Naguib Mahfouz","Pete"],[77,2023,7,"2034","","John"],[78,2023,8,"The Great Believers","Rebecca Makkai","Josh"],[79,2023,10,"Rabbits","Terry Miles","Brian"],[80,2023,11,"Rabbit Hutch","Tess Gunty","Szymon"],[81,2023,12,"Assassination of Brangwain Spurge","MT Anderson","Chris"],[82,2024,1,"Prophet Song","Paul Lynch","Jof"],[83,2024,2,"Small Gods","Terry Pratchert","Pete"],[84,2024,5,"Mr Texas","Lawrence Wright","John"],[85,2024,6,"The Only One Left","Riley Sager","Josh"],[86,2024,9,"Dark Days","Randy Blithe","Brian"],[87,2024,10,"Southern Book Clubs Guide To Slaying Vampires","Grady Hendrix","Szymon"],[88,2024,11,"Nicked","MT Anderson","Chris"],[89,2024,12,"James","Percival Everett","Jof"],[90,2025,1,"Glorious Exploits","Ferdia Lennon","Pete"],[91,2025,3,"Demon Copperhead","Barbara Kingsolver","John"],[92,2025,5,"Im Starting to Worry About This Black Box of Doom","Jason Parton","Brian"],[93,2025,6,"A Brightness Long Ago","Guy Gabriel Kay","Szymon"],[94,2025,6,"Train Dreams","Denis Johnson","Josh"],[95,2025,8,"Tree Of Smoke","Denis Johnson","Chris"],[96,2025,11,"The City in Glass","Nghi Vo","Jof"],[97,2025,12,"Maniac","Benjamin Labatut","Pete"],[98,2026,2,"Murder and Magic","Randall Garrett","John"],[99,2026,3,"Three Bags Full","","Brian"],[100,2026,6,"The Devils","Joe Abercrombie","Szymon"],[101,2026,8,"Ratners Star","Don DeLillo","Chris"],[102,2026,8,"Atavists","Lydia Millet","Jof"],[103,2026,10,"A short history of tractors in Ukrainian","Marina Lewycka","Pete"],[104,2026,11,"Cahokia Jazz","Francis Spufford","John"],[105,2026,12,"Our Winter Monster","Dennis Mahoney","Brian"]],"scores":[[35,"Jof",78.0],[35,"Szymon",65.0],[35,"Pete",83.0],[35,"John",91.0],[35,"Chris",72.0],[35,"Josh",78.0],[35,"Pat",75.0],[36,"Jof",25.0],[36,"Szymon",85.0],[36,"Pete",87.0],[36,"John",76.4],[36,"Chris",72.0],[36,"Josh",77.0],[36,"Pat",79.0],[37,"Jof",69.0],[37,"Szymon",62.0],[37,"Pete",40.0],[37,"John",55.5],[37,"Chris",79.0],[37,"Josh",67.43],[37,"Pat",68.3],[38,"Jof",45.0],[38,"Szymon",20.0],[38,"Pete",66.0],[38,"John",25.0],[38,"Chris",58.5],[38,"Josh",71.0],[38,"Pat",29.7],[39,"Jof",73.0],[39,"Szymon",70.0],[39,"Pete",68.0],[39,"John",91.5],[39,"Chris",86.5],[39,"Josh",76.8],[39,"Pat",80.9],[39,"Chewy",70.0],[40,"Jof",75.0],[40,"Szymon",65.0],[40,"Pete",78.0],[40,"John",75.0],[40,"Chris",44.44],[40,"Josh",75.0],[40,"Pat",79.0],[41,"Jof",30.0],[41,"Szymon",23.0],[41,"Pete",38.0],[41,"John",20.0],[41,"Chris",54.0],[41,"Josh",33.0],[41,"Pat",17.0],[42,"Jof",62.0],[42,"Szymon",65.0],[42,"Pete",65.0],[42,"John",80.0],[42,"Chris",37.5],[42,"Josh",70.0],[42,"Pat",71.0],[43,"Jof",79.0],[43,"Szymon",65.0],[43,"Pete",54.0],[43,"John",40.0],[43,"Chris",85.7],[43,"Josh",71.0],[43,"Pat",73.0],[44,"Jof",88.0],[44,"Szymon",82.0],[44,"Pete",79.0],[44,"John",90.0],[44,"Chris",85.8],[44,"Josh",83.0],[44,"Pat",83.0],[45,"Jof",70.0],[45,"Szymon",62.5],[45,"Pete",65.0],[45,"John",49.0],[45,"Chris",73.2],[45,"Josh",66.8],[45,"Pat",69.0],[46,"Jof",24.0],[46,"Szymon",36.0],[46,"Pete",22.73],[46,"John",22.0],[46,"Chris",84.3],[46,"Josh",42.0],[46,"Pat",33.0],[47,"Jof",59.0],[47,"Szymon",49.5],[47,"Pete",61.0],[47,"John",61.0],[47,"Chris",62.8],[47,"Josh",50.1],[47,"Pat",82.0],[48,"Jof",12.0],[48,"Szymon",62.0],[48,"Pete",63.5],[48,"John",35.0],[48,"Chris",63.3],[48,"Josh",36.4],[48,"Pat",49.3],[49,"Jof",70.0],[49,"Szymon",42.0],[49,"Pete",75.0],[49,"John",70.0],[49,"Chris",39.2],[49,"Josh",49.9],[49,"Pat",83.0],[50,"Jof",75.0],[50,"Szymon",80.0],[50,"Pete",78.0],[50,"John",81.0],[50,"Chris",79.9],[50,"Josh",79.9],[50,"Pat",85.0],[51,"Jof",91.0],[51,"Szymon",85.0],[51,"Pete",72.0],[51,"John",82.0],[51,"Chris",86.7],[51,"Josh",85.0],[51,"Pat",71.0],[52,"Jof",79.0],[52,"Szymon",76.0],[52,"Pete",84.0],[52,"John",77.0],[52,"Chris",82.4],[52,"Josh",88.0],[52,"Pat",88.027],[53,"Jof",73.0],[53,"Szymon",57.0],[53,"Pete",72.0],[53,"John",65.0],[53,"Chris",73.4],[53,"Josh",84.0],[53,"Pat",84.29],[54,"Jof",79.0],[54,"Szymon",72.0],[54,"Pete",73.0],[54,"John",69.0],[54,"Chris",88.2],[54,"Josh",64.0],[54,"Pat",79.0],[54,"Chewy",78.0],[55,"Jof",50.0],[55,"Szymon",50.0],[55,"Pete",59.98],[55,"John",42.0],[55,"Chris",37.1],[55,"Josh",49.0],[55,"Pat",29.0],[55,"Chewy",45.0],[56,"Jof",65.0],[56,"Szymon",80.0],[56,"Pete",80.0],[56,"John",82.0],[56,"Chris",81.7],[56,"Josh",79.0],[56,"Pat",78.0],[56,"Chewy",83.0],[57,"Jof",60.0],[57,"Szymon",46.0],[57,"Pete",54.0],[57,"John",37.0],[57,"Chris",27.8],[57,"Josh",60.0],[57,"Pat",42.4],[57,"Chewy",70.0],[58,"Jof",79.0],[58,"Szymon",65.0],[58,"Pete",73.0],[58,"John",70.0],[58,"Chris",75.0],[58,"Josh",80.0],[58,"Pat",81.0],[58,"Chewy",75.0],[59,"Jof",80.0],[59,"Szymon",75.0],[59,"Pete",81.0],[59,"John",75.0],[59,"Chris",84.8],[59,"Josh",75.0],[59,"Pat",76.5],[60,"Jof",90.0],[60,"Szymon",75.0],[60,"Pete",84.0],[60,"John",85.0],[60,"Chris",89.4],[60,"Josh",88.0],[60,"Pat",72.0],[61,"Jof",50.0],[61,"Szymon",35.0],[61,"Pete",69.0],[61,"John",45.0],[61,"Chris",79.1],[61,"Josh",68.0],[62,"Jof",85.0],[62,"Szymon",82.0],[62,"Pete",81.0],[62,"John",80.0],[62,"Chris",87.9],[62,"Josh",78.0],[62,"Brian",70.0],[63,"Jof",59.0],[63,"Szymon",65.0],[63,"Pete",58.0],[63,"John",85.0],[63,"Chris",55.5],[63,"Josh",75.0],[63,"Brian",65.0],[64,"Jof",86.0],[64,"Szymon",81.0],[64,"Pete",86.0],[64,"John",87.0],[64,"Chris",83.9],[64,"Josh",86.0],[64,"Brian",86.0],[65,"Jof",10.0],[65,"Szymon",13.0],[65,"Pete",16.5],[65,"John",10.0],[65,"Chris",4.4],[65,"Josh",19.0],[65,"Brian",31.0],[66,"Jof",85.0],[66,"Szymon",72.0],[66,"Pete",85.0],[66,"John",87.0],[66,"Chris",85.1],[66,"Josh",85.0],[66,"Brian",93.0],[67,"Jof",74.0],[67,"Szymon",69.0],[67,"Pete",67.0],[67,"John",91.0],[67,"Chris",81.4],[67,"Josh",83.0],[67,"Brian",69.0],[68,"Jof",35.0],[68,"Szymon",25.0],[68,"Pete",21.0],[68,"John",42.0],[68,"Chris",59.8],[68,"Josh",29.0],[68,"Brian",43.0],[69,"Jof",29.0],[69,"Szymon",67.0],[69,"Pete",75.0],[69,"John",72.0],[69,"Chris",79.999],[69,"Josh",83.0],[69,"Brian",78.0],[70,"Jof",76.0],[70,"Szymon",70.0],[70,"Pete",76.0],[70,"John",83.0],[70,"Chris",60.1],[70,"Josh",72.0],[70,"Brian",68.0],[71,"Jof",82.0],[71,"Szymon",79.0],[71,"Pete",90.0],[71,"John",79.0],[71,"Chris",92.9],[71,"Josh",89.0],[71,"Brian",90.0],[72,"Jof",75.0],[72,"Szymon",65.0],[72,"Pete",73.0],[72,"John",86.0],[72,"Chris",79.9],[72,"Josh",72.0],[72,"Brian",73.0],[73,"Jof",73.0],[73,"Szymon",65.0],[73,"Pete",71.0],[73,"John",69.0],[73,"Chris",78.9],[73,"Josh",78.0],[73,"Brian",27.0],[74,"Jof",6.0],[74,"Szymon",25.0],[74,"Pete",55.0],[74,"John",3.0],[74,"Chris",86.2],[74,"Josh",61.0],[74,"Brian",60.0],[75,"Jof",49.0],[75,"Szymon",45.0],[75,"Pete",51.0],[75,"John",69.0],[75,"Chris",34.5],[75,"Josh",39.0],[75,"Brian",55.0],[76,"Jof",58.0],[76,"Szymon",72.0],[76,"Pete",76.0],[76,"John",79.0],[76,"Chris",82.2],[76,"Josh",72.0],[76,"Brian",84.0],[77,"Jof",42.0],[77,"Szymon",25.0],[77,"Pete",36.0],[77,"John",55.0],[77,"Chris",41.5],[77,"Josh",65.0],[77,"Brian",81.0],[78,"Jof",79.0],[78,"Szymon",79.0],[78,"Pete",78.0],[78,"John",86.0],[78,"Chris",71.8],[78,"Josh",82.0],[78,"Brian",84.0],[79,"Jof",45.0],[79,"Szymon",25.0],[79,"Pete",33.0],[79,"John",58.0],[79,"Chris",44.5],[79,"Josh",34.0],[79,"Brian",31.0],[80,"Jof",69.0],[80,"Szymon",79.0],[80,"Pete",61.0],[80,"John",79.0],[80,"Chris",72.1],[80,"Josh",62.0],[80,"Brian",31.0],[81,"Jof",89.0],[81,"Szymon",81.0],[81,"Pete",79.0],[81,"John",66.0],[81,"Chris",89.1],[81,"Josh",89.0],[81,"Brian",69.0],[82,"Jof",79.0],[82,"Szymon",30.0],[82,"Pete",84.0],[82,"John",82.0],[82,"Chris",89.5],[82,"Josh",79.0],[82,"Brian",71.0],[83,"Jof",75.0],[83,"Szymon",75.0],[83,"Pete",67.0],[83,"John",83.0],[83,"Chris",85.9],[83,"Josh",50.0],[83,"Brian",87.0],[84,"Jof",50.0],[84,"Szymon",60.0],[84,"Pete",61.0],[84,"John",55.0],[84,"Chris",61.1],[84,"Josh",69.0],[84,"Brian",51.0],[85,"Jof",45.0],[85,"Szymon",50.0],[85,"Pete",41.0],[85,"John",41.0],[85,"Chris",17.2],[85,"Josh",61.0],[85,"Brian",34.0],[86,"Jof",40.0],[86,"Szymon",22.0],[86,"Pete",45.0],[86,"John",11.0],[86,"Chris",57.5],[86,"Josh",25.0],[86,"Brian",81.0],[87,"Jof",39.0],[87,"Szymon",25.0],[87,"Pete",64.1],[87,"John",61.0],[87,"Chris",54.7],[87,"Josh",71.0],[87,"Brian",13.0],[88,"Jof",80.0],[88,"Szymon",75.0],[88,"Pete",82.0],[88,"John",89.0],[88,"Chris",93.6],[88,"Josh",35.0],[88,"Brian",81.0],[89,"Jof",78.0],[89,"Szymon",75.0],[89,"Pete",72.0],[89,"John",92.0],[89,"Chris",81.1],[89,"Josh",93.0],[89,"Brian",21.0],[90,"Jof",85.0],[90,"Szymon",88.0],[90,"Pete",85.0],[90,"John",93.0],[90,"Chris",83.2],[90,"Josh",83.0],[90,"Brian",78.0],[91,"Jof",74.0],[91,"Szymon",75.0],[91,"Pete",81.0],[91,"John",91.0],[91,"Chris",69.9],[91,"Josh",97.0],[91,"Brian",41.0],[92,"Jof",69.0],[92,"Szymon",42.0],[92,"Pete",61.0],[92,"John",47.0],[92,"Chris",69.69],[92,"Josh",71.0],[92,"Brian",66.0],[93,"Jof",75.0],[93,"Szymon",82.0],[93,"Pete",70.0],[93,"John",84.0],[93,"Chris",76.769],[93,"Josh",65.0],[93,"Brian",89.0],[94,"Jof",76.0],[94,"Szymon",76.0],[94,"Pete",77.0],[94,"John",81.0],[94,"Chris",80.0],[94,"Josh",81.0],[94,"Brian",78.0],[95,"Jof",50.0],[95,"Szymon",70.0],[95,"Pete",78.0],[95,"John",85.0],[95,"Chris",83.4],[95,"Josh",90.0],[95,"Brian",49.0],[96,"Jof",39.0],[96,"Szymon",39.0],[96,"Pete",40.0],[96,"John",50.0],[96,"Chris",49.4],[96,"Josh",55.0],[96,"Brian",85.0],[97,"Jof",60.0],[97,"Szymon",45.0],[97,"Pete",73.0],[97,"John",82.0],[97,"Chris",80.5],[97,"Josh",80.0],[97,"Brian",85.0],[98,"Jof",69.0],[98,"Szymon",42.0],[98,"Pete",60.0],[98,"John",62.0],[98,"Chris",51.2],[98,"Josh",51.0],[98,"Brian",11.0],[99,"Jof",68.0],[99,"Szymon",55.0],[99,"Pete",69.69],[99,"John",79.0],[99,"Chris",62.2],[99,"Brian",72.0],[100,"Jof",89.69],[100,"Szymon",88.0],[100,"Pete",83.0],[100,"John",86.9],[100,"Chris",64.8],[100,"Josh",65.0],[100,"Brian",79.69],[101,"Jof",5.0],[101,"Szymon",22.0],[101,"Pete",29.5],[101,"John",1.0],[101,"Chris",85.7],[101,"Brian",10.1],[102,"Jof",40.0],[102,"Szymon",42.0],[102,"Pete",59.0],[102,"John",80.0],[102,"Chris",55.5],[102,"Brian",35.0],[103,"Jof",75.0],[103,"Szymon",75.0],[103,"Pete",82.5],[103,"John",83.0],[103,"Chris",81.8],[103,"Brian",65.0],[104,"Jof",60.0],[104,"Szymon",45.0],[104,"Pete",72.0],[104,"John",91.0],[104,"Chris",41.1],[104,"Brian",59.0],[104,"Joe",69.0],[105,"Jof",39.0],[105,"Szymon",38.0],[105,"Pete",59.9],[105,"John",69.0],[105,"Chris",29.9],[105,"Brian",31.0],[105,"Joe",44.0]],"prescores":[[63,"Szymon",75.0],[63,"Pete",62.2],[63,"Brian",65.0],[63,"John",83.0],[63,"Chris",59.2],[63,"Jof",59.0],[63,"Josh",79.0],[64,"Szymon",75.0],[64,"Pete",82.0],[64,"Brian",84.75],[64,"John",87.0],[64,"Chris",79.9994],[64,"Jof",86.0],[64,"Josh",84.0],[65,"Szymon",15.0],[65,"Pete",19.5],[65,"Brian",72.0],[65,"John",9.0],[65,"Chris",19.2],[65,"Jof",35.0],[65,"Josh",19.0],[66,"Szymon",60.0],[66,"Pete",83.0],[66,"Brian",89.0],[66,"John",87.0],[66,"Chris",84.9],[66,"Jof",85.0],[66,"Josh",85.0],[67,"Szymon",70.0],[67,"Pete",59.0],[67,"Brian",69.0],[67,"John",91.0],[67,"Chris",77.7],[67,"Jof",74.0],[67,"Josh",83.0],[68,"Szymon",40.0],[68,"Pete",23.0],[68,"Brian",43.0],[68,"John",42.0],[68,"Chris",69.8],[68,"Jof",49.0],[68,"Josh",29.0],[69,"Szymon",68.0],[69,"Pete",74.0],[69,"Brian",78.0],[69,"John",67.0],[69,"Chris",79.9999],[69,"Jof",30.0],[69,"Josh",83.0],[70,"Szymon",70.0],[70,"Pete",72.0],[70,"Brian",74.0],[70,"John",83.0],[70,"Chris",61.7],[70,"Jof",75.0],[70,"Josh",72.0],[71,"Szymon",83.0],[71,"Pete",85.0],[71,"Brian",89.99],[71,"John",77.0],[71,"Chris",93.4],[71,"Jof",82.0],[71,"Josh",89.0],[72,"Szymon",65.0],[72,"Pete",64.0],[72,"Brian",73.0],[72,"John",86.0],[72,"Chris",78.8],[72,"Jof",75.0],[72,"Josh",77.0],[74,"Szymon",40.0],[74,"Pete",55.0],[74,"Brian",61.0],[74,"John",3.0],[74,"Chris",87.8],[74,"Jof",5.0],[74,"Josh",61.0],[75,"Szymon",45.0],[75,"Pete",47.0],[75,"Brian",61.0],[75,"John",73.0],[75,"Chris",39.1],[75,"Jof",39.0],[75,"Josh",32.0],[76,"Szymon",72.0],[76,"Pete",71.0],[76,"Brian",84.0],[76,"John",79.0],[76,"Chris",79.1],[76,"Jof",49.0],[76,"Josh",72.0],[77,"Szymon",35.0],[77,"Pete",38.0],[77,"Brian",89.0],[77,"John",62.0],[77,"Chris",48.2],[77,"Jof",49.0],[77,"Josh",88.0],[78,"Szymon",82.0],[78,"Pete",73.0],[78,"Brian",84.0],[78,"John",86.0],[78,"Chris",75.5],[78,"Jof",80.0],[78,"Josh",82.0],[79,"Szymon",30.0],[79,"Pete",33.0],[79,"Brian",58.0],[79,"John",62.0],[79,"Chris",48.8],[79,"Jof",60.0],[79,"Josh",68.0],[80,"Szymon",79.0],[80,"Pete",59.0],[80,"Brian",31.0],[80,"John",78.0],[80,"Chris",73.1],[80,"Jof",79.0],[80,"Josh",40.5],[81,"Szymon",85.0],[81,"Pete",75.0],[81,"Brian",65.0],[81,"John",66.0],[81,"Chris",87.2],[81,"Jof",85.0],[81,"Josh",88.0],[82,"Szymon",35.0],[82,"Pete",84.0],[82,"Brian",71.0],[82,"John",82.0],[82,"Chris",87.6],[82,"Jof",69.0],[82,"Josh",79.9],[83,"Szymon",75.0],[83,"Pete",67.0],[83,"Brian",87.0],[83,"John",83.0],[83,"Chris",87.6],[83,"Jof",85.0],[84,"Szymon",69.0],[84,"Pete",63.0],[84,"Brian",71.0],[84,"John",71.0],[84,"Chris",66.9],[84,"Jof",65.0],[84,"Josh",80.0],[85,"Szymon",50.0],[85,"Pete",42.0],[85,"Brian",37.0],[85,"John",41.0],[85,"Chris",30.1],[85,"Jof",75.0],[85,"Josh",80.0],[86,"Szymon",25.0],[86,"Pete",38.0],[86,"Brian",81.0],[86,"John",11.0],[86,"Chris",62.1],[86,"Jof",40.0],[86,"Josh",25.0],[87,"Szymon",15.0],[87,"Pete",64.0],[87,"Brian",13.0],[87,"John",61.0],[87,"Chris",54.7],[87,"Jof",39.0],[87,"Josh",85.0],[88,"Szymon",70.0],[88,"Pete",77.0],[88,"Brian",81.0],[88,"John",89.0],[88,"Chris",94.2],[88,"Jof",80.0],[88,"Josh",35.0],[89,"Szymon",82.0],[89,"Pete",65.0],[89,"Brian",34.0],[89,"John",92.0],[89,"Chris",78.8],[89,"Jof",80.0],[89,"Josh",91.0],[90,"Szymon",85.0],[90,"Pete",82.0],[90,"Brian",71.0],[90,"John",87.0],[90,"Chris",82.5],[90,"Jof",85.0],[90,"Josh",72.0],[91,"Szymon",82.0],[91,"Pete",79.0],[91,"Brian",51.0],[91,"John",91.0],[91,"Chris",68.6],[91,"Jof",74.0],[91,"Josh",91.0],[92,"Szymon",56.0],[92,"Pete",58.0],[92,"Brian",66.0],[92,"John",69.6969],[92,"Chris",47.0],[92,"Jof",69.0],[92,"Josh",70.0],[93,"Szymon",82.0],[93,"Pete",65.0],[93,"Brian",81.0],[93,"John",84.0],[93,"Chris",76.7668],[93,"Jof",80.0],[93,"Josh",65.0],[94,"Szymon",76.0],[94,"Pete",74.0],[94,"Brian",72.0],[94,"John",81.0],[94,"Chris",80.0],[94,"Jof",70.0],[94,"Josh",78.0],[95,"Szymon",62.0],[95,"Pete",78.0],[95,"Brian",49.0],[95,"John",85.0],[95,"Chris",81.1],[95,"Jof",60.0],[95,"Josh",88.0],[96,"Szymon",45.0],[96,"Pete",45.0],[96,"Brian",91.0],[96,"John",62.0],[96,"Chris",57.7],[96,"Jof",39.0],[96,"Josh",65.0],[97,"Szymon",35.0],[97,"Pete",79.0],[97,"Brian",89.999],[97,"John",82.0],[97,"Chris",83.2],[97,"Jof",70.0],[97,"Josh",75.0],[98,"Szymon",42.0],[98,"Pete",61.0],[98,"Brian",11.0],[98,"John",62.0],[98,"Chris",51.1],[98,"Jof",60.0],[98,"Josh",51.0],[99,"Szymon",57.0],[99,"Pete",68.0],[99,"Brian",73.0],[99,"John",79.0],[99,"Chris",62.2],[100,"Szymon",83.0],[100,"Pete",83.0],[100,"Brian",81.0],[100,"John",85.0],[100,"Chris",60.9],[100,"Jof",90.0],[100,"Josh",65.0],[101,"Szymon",15.0],[101,"Pete",22.0],[101,"Brian",11.0],[101,"John",15.0],[101,"Chris",85.8],[101,"Jof",5.0],[102,"Szymon",62.0],[102,"Pete",61.0],[102,"Brian",37.0],[102,"John",87.0],[102,"Chris",66.0],[102,"Jof",60.0],[103,"Szymon",75.0],[103,"Pete",81.0],[103,"Brian",65.0],[103,"John",83.0],[103,"Chris",79.9],[103,"Jof",75.0],[104,"Szymon",65.0],[104,"Pete",69.9],[104,"Brian",64.0],[104,"John",91.0],[104,"Chris",38.8],[104,"Jof",50.0],[104,"Joe",62.5],[104,"Dana",60.0],[105,"Szymon",45.0],[105,"Pete",61.0],[105,"Brian",31.0],[105,"John",69.0],[105,"Chris",40.146],[105,"Jof",40.0],[105,"Joe",43.7]]};

/** Run once from the editor (choose "setup", press Run). Safe to run again: it never overwrites a tab that has data. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var m = ss.getSheetByName(MEMBERS) || ss.insertSheet(MEMBERS);
  if (m.getLastRow() < 2) {
    var rows = [['Name (hosting order)']].concat(START_MEMBERS.map(function (n) { return [n]; }));
    m.getRange(1, 1, rows.length, 1).setValues(rows);
    m.getRange(1, 1).setFontWeight('bold');
    m.setFrozenRows(1);
  }
  var em = ss.getSheetByName(EMERITUS) || ss.insertSheet(EMERITUS);
  if (em.getLastRow() < 2) {
    var er = [['Name']].concat(START_EMERITUS.map(function (n) { return [n]; }));
    em.getRange(1, 1, er.length, 1).setValues(er);
    em.getRange(1, 1).setFontWeight('bold');
    em.setFrozenRows(1);
  }
  var h = sheet_(HISTORY, HISTORY_HEADERS, false);
  if (h.getLastRow() < 2) {
    var hr = SEED.history.map(function (r) { return r.concat(['', '']); });
    h.getRange(2, 4, hr.length, 2).setNumberFormat('@');
    h.getRange(2, 1, hr.length, HISTORY_HEADERS.length).setValues(hr);
  }
  var s = sheet_(SCORES, SCORE_HEADERS, false);
  if (s.getLastRow() < 2) {
    var sr = SEED.scores.map(function (r) { return r.concat(['']); });
    s.getRange(2, 1, sr.length, SCORE_HEADERS.length).setValues(sr);
  }
  var p = sheet_(PRESCORES, PRESCORE_HEADERS, false);
  if (p.getLastRow() < 2) {
    var pr = SEED.prescores.map(function (r) { return r.concat(['']); });
    p.getRange(2, 1, pr.length, PRESCORE_HEADERS.length).setValues(pr);
  }
  sheet_(REVEALS, REVEAL_HEADERS, false);
  var mt = sheet_(MEETINGS, MEETING_HEADERS, true);
  // Tabs made by an earlier version: add the Whiskey column header.
  if (!str_(h.getRange(1, 8).getValue())) h.getRange(1, 8).setValue('Whiskey').setFontWeight('bold');
  if (!str_(mt.getRange(1, 12).getValue())) { mt.getRange(1, 12).setValue('Whiskey').setFontWeight('bold'); mt.getRange(1, 12, mt.getMaxRows(), 1).setNumberFormat('@'); }
  sheet_(RESPONSES, RESPONSE_HEADERS, true);
  var old = ss.getSheetByName('Sheet1');
  if (old && old.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(old);
}

function sheet_(name, headers, asText) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    // Plain text so Sheets never turns "2027-01-14" into a date or "19:00" into a time.
    if (asText) sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function str_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function clip_(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }
function rows_(sh, width) {
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues();
}

function members_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MEMBERS);
  if (!sh || sh.getLastRow() < 2) return START_MEMBERS.slice();
  return rows_(sh, 1).map(function (r) { return str_(r[0]); }).filter(function (n) { return n; });
}

function emeritus_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EMERITUS);
  if (!sh || sh.getLastRow() < 2) return [];
  var active = members_();
  return rows_(sh, 1).map(function (r) { return str_(r[0]); }).filter(function (n) { return n && active.indexOf(n) < 0; });
}

function history_() {
  return rows_(sheet_(HISTORY, HISTORY_HEADERS, false), HISTORY_HEADERS.length).map(function (r, i) {
    return { row: i + 2, n: Number(r[0]) || 0, year: Number(r[1]) || 0, month: Number(r[2]) || 0,
      book: str_(r[3]), author: str_(r[4]), host: str_(r[5]), meetingId: str_(r[6]), whiskey: str_(r[7]) };
  }).filter(function (h) { return h.n > 0; });
}

function scores_(tab) {
  var name = tab || SCORES;
  return rows_(sheet_(name, name === PRESCORES ? PRESCORE_HEADERS : SCORE_HEADERS, false), 4).map(function (r, i) {
    var v = parseFloat(String(r[2]).replace(/[^\d.]/g, ''));
    return { row: i + 2, n: Number(r[0]) || 0, name: str_(r[1]), score: isNaN(v) ? null : v };
  }).filter(function (x) { return x.n > 0 && x.name && x.score !== null; });
}

function meetings_() {
  return rows_(sheet_(MEETINGS, MEETING_HEADERS, true), MEETING_HEADERS.length).map(function (r, i) {
    return {
      row: i + 2, id: str_(r[0]), host: str_(r[1]), book: str_(r[2]), author: str_(r[3]), time: str_(r[4]), notes: str_(r[5]),
      dates: str_(r[6]).split(/[,\s]+/).filter(isDate_).sort(),
      locked: isDate_(str_(r[7])) ? str_(r[7]) : '', status: str_(r[8]) || 'open', created: str_(r[9]), whiskey: str_(r[11])
    };
  }).filter(function (m) { return m.id; });
}
function writeMeeting_(m) {
  var sh = sheet_(MEETINGS, MEETING_HEADERS, true);
  var row = [m.id, m.host, m.book, m.author, m.time, m.notes, m.dates.join(', '), m.locked, m.status, m.created, new Date().toISOString(), m.whiskey || ''];
  var at = m.row || sh.getLastRow() + 1;
  sh.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

function responses_() {
  return rows_(sheet_(RESPONSES, RESPONSE_HEADERS, true), RESPONSE_HEADERS.length).map(function (r, i) {
    var answers = {};
    str_(r[2]).split(',').forEach(function (pair) {
      var p = pair.split(':');
      var d = (p[0] || '').trim(), a = (p[1] || '').trim();
      if (isDate_(d) && ANSWERS[a]) answers[d] = a;
    });
    return { row: i + 2, meetingId: str_(r[0]), name: str_(r[1]), answers: answers, note: str_(r[3]) };
  }).filter(function (x) { return x.meetingId && x.name; });
}

function revealed_() {
  var set = {};
  rows_(sheet_(REVEALS, REVEAL_HEADERS, false), 1).forEach(function (r) { if (Number(r[0])) set[Number(r[0])] = true; });
  return set;
}
/** Old meetings (no app meeting ID) are always open; app meetings open once certified. */
function isRevealedFn_(hist) {
  var rev = revealed_(), fromApp = {};
  hist.forEach(function (h) { if (h.meetingId) fromApp[h.n] = true; });
  return function (n) { return !fromApp[n] || !!rev[n]; };
}

/** Keep the History tab in step with a meeting's locked date. */
function syncHistory_(m) {
  var sh = sheet_(HISTORY, HISTORY_HEADERS, false);
  var all = history_();
  var mine = all.filter(function (h) { return h.meetingId === m.id; })[0];
  if (!m.locked || m.status === 'cancelled') {
    if (mine) sh.deleteRow(mine.row);
    return;
  }
  var y = Number(m.locked.slice(0, 4)), mo = Number(m.locked.slice(5, 7));
  var n = mine ? mine.n : all.reduce(function (a, h) { return Math.max(a, h.n); }, 0) + 1;
  var at = mine ? mine.row : sh.getLastRow() + 1;
  sh.getRange(at, 4, 1, 2).setNumberFormat('@');
  sh.getRange(at, 8).setNumberFormat('@');
  var whiskey = m.whiskey || (mine && mine.whiskey) || '';
  sh.getRange(at, 1, 1, HISTORY_HEADERS.length).setValues([[n, y, mo, m.book, m.author, m.host, m.id, whiskey]]);
}

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.action === 'all') {
    var hist = history_();
    var open = isRevealedFn_(hist);
    var me = str_(q.name);
    var pres = scores_(PRESCORES);
    return json_({
      ok: true,
      members: members_(),
      emeritus: emeritus_(),
      history: hist.map(function (h) { return { n: h.n, year: h.year, month: h.month, book: h.book, author: h.author, host: h.host, meetingId: h.meetingId, whiskey: h.whiskey }; }),
      scores: scores_().map(function (x) { return [x.n, x.name, x.score]; }),
      // Hidden prescores are left out, except your own; prescoreStatus says who has entered one.
      prescores: pres.filter(function (x) { return open(x.n) || (me && x.name === me); }).map(function (x) { return [x.n, x.name, x.score]; }),
      prescoreStatus: pres.filter(function (x) { return !open(x.n); }).map(function (x) { return [x.n, x.name]; }),
      revealed: Object.keys(revealed_()).map(Number),
      meetings: meetings_().filter(function (m) { return m.status !== 'cancelled'; }).map(function (m) {
        return { id: m.id, host: m.host, book: m.book, author: m.author, time: m.time, notes: m.notes, dates: m.dates, locked: m.locked, status: m.status, created: m.created, whiskey: m.whiskey };
      }),
      responses: responses_().map(function (x) { return { meetingId: x.meetingId, name: x.name, answers: x.answers, note: x.note }; })
    });
  }
  return json_({ ok: true, message: 'Books, Bourbon & Beer is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    var who = str_(b.name);
    var members = members_();
    var emeritus = emeritus_();
    var isMember = members.indexOf(who) >= 0, isEmeritus = emeritus.indexOf(who) >= 0;
    if (!isMember && !isEmeritus) return json_({ ok: false, error: 'Pick your name first.' });
    var now = new Date().toISOString();
    // Emeritus members can score, prescore, certify and add whiskey, but scheduling is for current members.
    var scoringActions = { whiskey: 1, prescore: 1, reveal: 1, scoresheet: 1, score: 1 };
    if (!isMember && !scoringActions[b.action]) return json_({ ok: false, error: 'Scheduling is for current members.' });

    if (b.action === 'score') {
      var n = Number(b.n);
      if (!history_().some(function (h) { return h.n === n; })) return json_({ ok: false, error: 'Unknown meeting.' });
      var ss = sheet_(SCORES, SCORE_HEADERS, false);
      var mineS = rows_(ss, 2).map(function (r, i) { return { row: i + 2, n: Number(r[0]), name: str_(r[1]) }; })
        .filter(function (x) { return x.n === n && x.name === who; })[0];
      var raw = String(b.score == null ? '' : b.score).trim();
      if (raw === '') { if (mineS) ss.deleteRow(mineS.row); return json_({ ok: true }); }
      var sc = Math.round(parseFloat(raw) * 10000) / 10000;
      if (isNaN(sc) || sc < 0 || sc > 100) return json_({ ok: false, error: 'Scores go from 0 to 100.' });
      ss.getRange(mineS ? mineS.row : ss.getLastRow() + 1, 1, 1, SCORE_HEADERS.length).setValues([[n, who, sc, now]]);
      return json_({ ok: true });
    }

    if (b.action === 'whiskey') {
      var wn = Number(b.n), wv = clip_(b.whiskey, 100);
      var wh = history_().filter(function (h) { return h.n === wn; })[0];
      if (!wh) return json_({ ok: false, error: 'Unknown meeting.' });
      var hs = sheet_(HISTORY, HISTORY_HEADERS, false);
      hs.getRange(wh.row, 8).setNumberFormat('@').setValue(wv);
      var wm = wh.meetingId && findMeeting_(wh.meetingId);
      if (wm) { wm.whiskey = wv; writeMeeting_(wm); }
      return json_({ ok: true });
    }
    if (b.action === 'prescore') {
      var pn = Number(b.n);
      if (!history_().some(function (h) { return h.n === pn; })) return json_({ ok: false, error: 'That meeting needs a locked-in date first.' });
      var pr = String(b.score == null ? '' : b.score).trim();
      if (pr !== '') { var pf = parseFloat(pr); if (isNaN(pf) || pf < 0 || pf > 100) return json_({ ok: false, error: 'Scores go from 0 to 100.' }); }
      saveColumn_(PRESCORES, pn, [{ name: who, pre: pr }], 'pre', now);
      return json_({ ok: true });
    }
    if (b.action === 'reveal') {
      var rn = Number(b.n);
      if (!history_().some(function (h) { return h.n === rn; })) return json_({ ok: false, error: 'Unknown meeting.' });
      if (!revealed_()[rn]) sheet_(REVEALS, REVEAL_HEADERS, false).appendRow([rn, now, who]);
      return json_({ ok: true });
    }

    if (b.action === 'scoresheet') {
      var sn = Number(b.n);
      if (!history_().some(function (h) { return h.n === sn; })) return json_({ ok: false, error: 'Unknown meeting.' });
      var list = Array.isArray(b.rows) ? b.rows : [];
      for (var k = 0; k < list.length; k++) {
        var bad = [list[k].pre, list[k].score].some(function (v) {
          var t = String(v == null ? '' : v).trim(); if (t === '') return false;
          var f = parseFloat(t); return isNaN(f) || f < 0 || f > 100;
        });
        if (bad) return json_({ ok: false, error: 'Scores go from 0 to 100 (check ' + str_(list[k].name) + ').' });
      }
      saveColumn_(SCORES, sn, list, 'score', now);
      saveColumn_(PRESCORES, sn, list, 'pre', now);
      return json_({ ok: true });
    }

    if (b.action === 'create') {
      var host = str_(b.host) || who;
      if (members.indexOf(host) < 0) return json_({ ok: false, error: 'Unknown host.' });
      var dates = cleanDates_(b.dates);
      if (!dates.length) return json_({ ok: false, error: 'Pick at least one date.' });
      var id = Utilities.getUuid().slice(0, 8);
      writeMeeting_({ id: id, host: host, book: clip_(b.book, 150), author: clip_(b.author, 100), time: clip_(b.time, 40), notes: clip_(b.notes, 500),
        dates: dates, locked: '', status: 'open', created: now, whiskey: clip_(b.whiskey, 100) });
      return json_({ ok: true, id: id });
    }

    var m = findMeeting_(str_(b.id));
    if (!m) return json_({ ok: false, error: 'That meeting is gone. Refresh and try again.' });

    if (b.action === 'update') {
      var nd = cleanDates_(b.dates);
      if (!nd.length) return json_({ ok: false, error: 'Keep at least one date.' });
      var nh = str_(b.host) || m.host;
      if (members.indexOf(nh) < 0) return json_({ ok: false, error: 'Unknown host.' });
      m.host = nh; m.book = clip_(b.book, 150); m.author = clip_(b.author, 100); m.time = clip_(b.time, 40); m.notes = clip_(b.notes, 500); m.dates = nd; m.whiskey = clip_(b.whiskey, 100);
      if (nd.indexOf(m.locked) < 0) { m.locked = ''; m.status = 'open'; }
      writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'respond') {
      var parts = [];
      var given = b.answers || {};
      m.dates.forEach(function (d) { if (ANSWERS[given[d]]) parts.push(d + ':' + given[d]); });
      var rs = sheet_(RESPONSES, RESPONSE_HEADERS, true);
      var mine = responses_().filter(function (x) { return x.meetingId === m.id && x.name === who; })[0];
      rs.getRange(mine ? mine.row : rs.getLastRow() + 1, 1, 1, RESPONSE_HEADERS.length).setNumberFormat('@')
        .setValues([[m.id, who, parts.join(', '), clip_(b.note, 300), now]]);
      return json_({ ok: true });
    }
    if (b.action === 'lock') {
      var d = str_(b.date);
      if (m.dates.indexOf(d) < 0) return json_({ ok: false, error: 'That date isn\'t one of the options.' });
      m.locked = d; m.status = 'set'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'unlock') {
      m.locked = ''; m.status = 'open'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'cancel') {
      m.status = 'cancelled'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** Upsert one book's scores (or prescores) for many people at once. Blank = remove. */
function saveColumn_(tab, n, list, key, now) {
  var sh = sheet_(tab, tab === PRESCORES ? PRESCORE_HEADERS : SCORE_HEADERS, false);
  var existing = {};
  rows_(sh, 2).forEach(function (r, i) { if (Number(r[0]) === n) existing[str_(r[1])] = i + 2; });
  var appends = [], deletes = [];
  list.forEach(function (row) {
    var who = clip_(row.name, 40);
    if (!who) return;
    if (row[key] === undefined || row[key] === null) return; // not sent: leave as is (hidden prescores)
    var raw = String(row[key]).trim();
    var at = existing[who];
    if (raw === '') { if (at) deletes.push(at); return; }
    var v = Math.round(parseFloat(raw) * 10000) / 10000;
    if (at) sh.getRange(at, 1, 1, 4).setValues([[n, who, v, now]]);
    else appends.push([n, who, v, now]);
  });
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, 4).setValues(appends);
  deletes.sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
}

function cleanDates_(list) {
  var seen = {};
  return (Array.isArray(list) ? list : []).map(str_).filter(function (d) {
    if (!isDate_(d) || seen[d]) return false;
    seen[d] = true;
    return true;
  }).sort().slice(0, 40);
}

function findMeeting_(id) {
  var all = meetings_();
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
