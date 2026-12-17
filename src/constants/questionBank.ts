import { Difficulty, QuestionCategory } from '../types';

export interface SeedQuestionEntry {
  questionId: string;
  questionText: string;
  category: QuestionCategory;
  difficulty: Difficulty;
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
}

export const CURATED_ZAKOVAT_QUESTIONS: SeedQuestionEntry[] = [
  {
    questionId: 'zak_hist_01',
    questionText:
      'In 1420, which Timurid astronomer and ruler founded a monumental observatory in Samarkand whose star catalog Zij-i-Sultani remained unmatched for over a century?',
    category: 'History',
    difficulty: 'easy',
    answer: 'Ulugh Beg',
    acceptedAnswers: ['ulugh beg', 'ulugbek', 'mirza muhammad taraghay'],
    explanation:
      'Ulugh Beg built the Samarkand Observatory in 1420 and calculated the length of the sidereal year to within a minute of modern values.',
  },
  {
    questionId: 'zak_hist_02',
    questionText:
      'Which 9th-century scholar working at the House of Wisdom in Baghdad wrote "Al-Kitab al-Mukhtasar fi Hisab al-Jabr wal-Muqabala", giving algebra its name?',
    category: 'History',
    difficulty: 'easy',
    answer: 'Al-Khwarizmi',
    acceptedAnswers: ['al-khwarizmi', 'khwarizmi', 'muhammad ibn musa al-khwarizmi', 'al khwarizmi'],
    explanation:
      'Muhammad ibn Musa al-Khwarizmi authored the foundational treatise on algebra ("al-jabr"), and his Latinized name gave rise to the word "algorithm".',
  },
  {
    questionId: 'zak_hist_03',
    questionText:
      'Named after a Carthaginian general, which strategic military maneuver uses double envelopment to surround an enemy force, famously executed at Cannae in 216 BCE?',
    category: 'History',
    difficulty: 'hard',
    answer: 'Pincer movement',
    acceptedAnswers: ['pincer movement', 'double envelopment', 'pincer', 'cannae maneuver'],
    explanation:
      'Hannibal Barca executed a classic double envelopment (pincer movement) at the Battle of Cannae, encircling a numerically superior Roman army.',
  },
  {
    questionId: 'zak_hist_04',
    questionText:
      'Which ancient Silk Road city, now in modern-day Uzbekistan, was known in antiquity as Marakanda and captured by Alexander the Great in 329 BCE?',
    category: 'History',
    difficulty: 'medium',
    answer: 'Samarkand',
    acceptedAnswers: ['samarkand', 'samarqand'],
    explanation:
      'Marakanda was the ancient Greek name for Samarkand, one of the oldest continuously inhabited cities in Central Asia.',
  },
  {
    questionId: 'zak_geo_01',
    questionText:
      'Uzbekistan shares a unique geographic distinction with only one other country on Earth (Liechtenstein). What is this distinction?',
    category: 'Geography',
    difficulty: 'medium',
    answer: 'Doubly landlocked',
    acceptedAnswers: ['doubly landlocked', 'double landlocked', 'doubly landlocked country'],
    explanation:
      'A doubly landlocked country is surrounded exclusively by other landlocked countries, requiring crossing at least two borders to reach an ocean.',
  },
  {
    questionId: 'zak_geo_02',
    questionText:
      'Which strait separates Europe from Africa at its narrowest point of roughly 14 kilometers?',
    category: 'Geography',
    difficulty: 'easy',
    answer: 'Strait of Gibraltar',
    acceptedAnswers: ['strait of gibraltar', 'gibraltar', 'gibraltar strait'],
    explanation:
      'The Strait of Gibraltar connects the Atlantic Ocean to the Mediterranean Sea between Spain and Morocco.',
  },
  {
    questionId: 'zak_geo_03',
    questionText:
      'Which deep tectonic lake in Siberia holds roughly 20 percent of the world’s unfrozen surface freshwater?',
    category: 'Geography',
    difficulty: 'easy',
    answer: 'Lake Baikal',
    acceptedAnswers: ['lake baikal', 'baikal'],
    explanation:
      'Lake Baikal is both the deepest (1,642 m) and oldest freshwater lake on Earth.',
  },
  {
    questionId: 'zak_geo_04',
    questionText:
      'Which volcanic island nation sits directly atop the Mid-Atlantic Ridge, causing the North American and Eurasian tectonic plates to pull apart across its landscape?',
    category: 'Geography',
    difficulty: 'medium',
    answer: 'Iceland',
    acceptedAnswers: ['iceland'],
    explanation:
      'Iceland is visibly split along the Mid-Atlantic Ridge, notably at Thingvellir National Park.',
  },
  {
    questionId: 'zak_sci_01',
    questionText:
      'In 1025, Ibn Sina (Avicenna) completed a five-volume medical encyclopedia that served as the standard medical text in Europe and the Islamic world for centuries. What is its English title?',
    category: 'Science',
    difficulty: 'medium',
    answer: 'The Canon of Medicine',
    acceptedAnswers: ['the canon of medicine', 'canon of medicine', 'al-qanun fi al-tibb', 'qanun'],
    explanation:
      'Ibn Sina’s Al-Qanun fi al-Tibb (The Canon of Medicine) systematized clinical trials, pharmacology, and contagious disease principles.',
  },
  {
    questionId: 'zak_sci_02',
    questionText:
      'What phenomenon causes the apparent frequency of a wave to change for an observer moving relative to the wave source, used to measure the expansion of the universe?',
    category: 'Science',
    difficulty: 'easy',
    answer: 'Doppler effect',
    acceptedAnswers: ['doppler effect', 'doppler shift', 'redshift'],
    explanation:
      'Christian Doppler described the frequency shift in 1842; optical redshift later confirmed cosmic expansion.',
  },
  {
    questionId: 'zak_sci_03',
    questionText:
      'Which chemical element, liquid at standard room temperature and pressure, takes its symbol Hg from the Greek word "hydrargyrum" meaning liquid silver?',
    category: 'Science',
    difficulty: 'easy',
    answer: 'Mercury',
    acceptedAnswers: ['mercury', 'quicksilver'],
    explanation:
      'Mercury (Hg) is the only metallic element that is liquid at standard room temperature.',
  },
  {
    questionId: 'zak_sci_04',
    questionText:
      'Named after a Dutch physicist, what quantum effect causes two uncharged conducting plates placed nanometers apart in a vacuum to attract each other due to vacuum fluctuations?',
    category: 'Science',
    difficulty: 'expert',
    answer: 'Casimir effect',
    acceptedAnswers: ['casimir effect', 'casimir force', 'casimir'],
    explanation:
      'Predicted by Hendrik Casimir in 1948, the Casimir effect arises from restricted zero-point electromagnetic modes between closely spaced plates.',
  },
  {
    questionId: 'zak_math_01',
    questionText:
      'Which famous irrational number appears in Euler’s identity alongside e, i, 1, and 0?',
    category: 'Mathematics',
    difficulty: 'easy',
    answer: 'Pi',
    acceptedAnswers: ['pi', 'π'],
    explanation:
      'Euler’s identity, e^(iπ) + 1 = 0, links five fundamental mathematical constants in a single equation.',
  },
  {
    questionId: 'zak_math_02',
    questionText:
      'In graph theory, what classic 18th-century problem asked whether a citizen could cross all seven bridges of a Prussian city exactly once?',
    category: 'Mathematics',
    difficulty: 'medium',
    answer: 'Seven Bridges of Konigsberg',
    acceptedAnswers: ['seven bridges of konigsberg', 'konigsberg bridge problem', 'bridges of konigsberg', 'konigsberg'],
    explanation:
      'Leonhard Euler proved no such walk exists in 1736, laying the foundations of graph theory and topology.',
  },
  {
    questionId: 'zak_math_03',
    questionText:
      'What is the only even prime number?',
    category: 'Mathematics',
    difficulty: 'easy',
    answer: '2',
    acceptedAnswers: ['2', 'two'],
    explanation:
      'Every other even integer is divisible by 2, leaving 2 as the sole even prime.',
  },
  {
    questionId: 'zak_math_04',
    questionText:
      'Which theorem states that no three positive integers a, b, and c satisfy a^n + b^n = c^n for any integer value of n greater than 2?',
    category: 'Mathematics',
    difficulty: 'hard',
    answer: 'Fermat Last Theorem',
    acceptedAnswers: ["fermat's last theorem", 'fermat last theorem', 'fermats last theorem'],
    explanation:
      'Proposed by Pierre de Fermat in 1637, the theorem remained unproven until Andrew Wiles completed the proof in 1994.',
  },
  {
    questionId: 'zak_lit_01',
    questionText:
      'Which 15th-century poet and statesman elevated Chagatai Turkic to a premier literary language with works such as "Khamsa" and "Muhakamat al-Lughatayn"?',
    category: 'Literature',
    difficulty: 'medium',
    answer: 'Alisher Navoi',
    acceptedAnswers: ['alisher navoi', 'navoi', 'alisher navoiy', 'mir ali-shir navai'],
    explanation:
      'Alisher Navoi demonstrated the expressive richness of the Turkic language in his Khamsa and linguistic treatise Muhakamat al-Lughatayn.',
  },
  {
    questionId: 'zak_lit_02',
    questionText:
      'In Cervantes’ novel, what is the name of Don Quixote’s faithful, pragmatic squire who rides a donkey named Dapple?',
    category: 'Literature',
    difficulty: 'easy',
    answer: 'Sancho Panza',
    acceptedAnswers: ['sancho panza', 'sancho'],
    explanation:
      'Sancho Panza serves as the down-to-earth foil to Don Quixote’s chivalric idealism.',
  },
  {
    questionId: 'zak_lit_03',
    questionText:
      'Which dystopian novel by Ray Bradbury derives its title from the temperature at which book paper allegedly catches fire and burns?',
    category: 'Literature',
    difficulty: 'easy',
    answer: 'Fahrenheit 451',
    acceptedAnswers: ['fahrenheit 451', '451'],
    explanation:
      'Published in 1953, Fahrenheit 451 depicts a future society where "firemen" burn outlawed books.',
  },
  {
    questionId: 'zak_lit_04',
    questionText:
      'Which short story collection by Jorge Luis Borges includes "The Library of Babel" and "The Garden of Forking Paths"?',
    category: 'Literature',
    difficulty: 'expert',
    answer: 'Ficciones',
    acceptedAnswers: ['ficciones', 'fictions'],
    explanation:
      'Published in 1944, Ficciones established Borges’ reputation for labyrinthine philosophical short fiction.',
  },
  {
    questionId: 'zak_tech_01',
    questionText:
      'Who wrote the first published algorithm intended to be carried out by Charles Babbage’s Analytical Engine in 1843?',
    category: 'Technology',
    difficulty: 'easy',
    answer: 'Ada Lovelace',
    acceptedAnswers: ['ada lovelace', 'lovelace', 'augusta ada king'],
    explanation:
      'Ada Lovelace recognized that the Analytical Engine could manipulate symbols beyond pure arithmetic and authored an algorithm for Bernoulli numbers.',
  },
  {
    questionId: 'zak_tech_02',
    questionText:
      'In cryptography, which three-letter initials belong to the inventors of the first widely used public-key cryptosystem published in 1977?',
    category: 'Technology',
    difficulty: 'medium',
    answer: 'RSA',
    acceptedAnswers: ['rsa', 'rivest shamir adleman'],
    explanation:
      'Ron Rivest, Adi Shamir, and Leonard Adleman developed RSA based on the practical difficulty of factoring large semiprimes.',
  },
  {
    questionId: 'zak_tech_03',
    questionText:
      'Which 1991 programming language created by Guido van Rossum was named not after a reptile, but after a British comedy troupe?',
    category: 'Technology',
    difficulty: 'easy',
    answer: 'Python',
    acceptedAnswers: ['python'],
    explanation:
      'Guido van Rossum named Python while reading scripts from Monty Python’s Flying Circus.',
  },
  {
    questionId: 'zak_tech_04',
    questionText:
      'What consensus problem in distributed systems is named after a metaphor involving generals surrounding a city and communicating only by unreliable messengers?',
    category: 'Technology',
    difficulty: 'hard',
    answer: 'Byzantine Generals Problem',
    acceptedAnswers: ['byzantine generals problem', 'byzantine fault tolerance', 'byzantine generals'],
    explanation:
      'Formulated by Lamport, Shostak, and Pease in 1982, it models how distributed nodes reach agreement even when some nodes behave maliciously.',
  },
  {
    questionId: 'zak_logic_01',
    questionText:
      'A clock chimes 6 times in 5 seconds (measured from the first chime to the sixth). Assuming uniform intervals, how many seconds does it take to chime 12 times?',
    category: 'Logic',
    difficulty: 'medium',
    answer: '11',
    acceptedAnswers: ['11', 'eleven', '11 seconds'],
    explanation:
      '6 chimes have 5 intervals of 1 second each. 12 chimes have 11 intervals, taking 11 seconds.',
  },
  {
    questionId: 'zak_logic_02',
    questionText:
      'You enter a dark room with one match, an oil lamp, a candle, and a wood stove. Which one should you light first?',
    category: 'Logic',
    difficulty: 'easy',
    answer: 'The match',
    acceptedAnswers: ['the match', 'match'],
    explanation:
      'You must light the match before you can use it to ignite the lamp, candle, or stove.',
  },
  {
    questionId: 'zak_logic_03',
    questionText:
      'In a famous paradox, if a ship has every single wooden plank replaced over decades until none of the original material remains, is it still the same ship? Name this paradox.',
    category: 'Logic',
    difficulty: 'medium',
    answer: 'Ship of Theseus',
    acceptedAnswers: ['ship of theseus', 'theseus ship', 'theseus paradox'],
    explanation:
      'Recorded by Plutarch, the Ship of Theseus explores whether an object that has had all of its components replaced remains fundamentally the same object.',
  },
  {
    questionId: 'zak_logic_04',
    questionText:
      'Three switches outside a closed room control three incandescent bulbs inside. You may flip switches freely, then enter the room once. Besides light, what physical property lets you identify all three bulbs?',
    category: 'Logic',
    difficulty: 'hard',
    answer: 'Heat',
    acceptedAnswers: ['heat', 'temperature', 'warmth'],
    explanation:
      'Turn switch 1 on for 5 minutes then turn it off, turn switch 2 on, and leave switch 3 off. Inside: the lit bulb is switch 2, the warm dark bulb is switch 1, and the cold dark bulb is switch 3.',
  },
  {
    questionId: 'zak_gen_01',
    questionText:
      'In the traditional game of Zakovat, what is the standard duration in seconds given to a team to discuss and write down their answer after a question is read?',
    category: 'General Knowledge',
    difficulty: 'easy',
    answer: '60',
    acceptedAnswers: ['60', '60 seconds', 'one minute', '1 minute'],
    explanation:
      'Classic Zakovat rounds grant 60 seconds (one minute) of team deliberation per question.',
  },
  {
    questionId: 'zak_gen_02',
    questionText:
      'Which nocturnal bird serves as the traditional symbol of wisdom and of intellectual quiz clubs such as Zakovat and What? Where? When?',
    category: 'General Knowledge',
    difficulty: 'easy',
    answer: 'Owl',
    acceptedAnswers: ['owl', 'crystal owl'],
    explanation:
      'Associated with Athena, the owl represents insight and vigilance; championship trophies often take the form of a Crystal Owl.',
  },
  {
    questionId: 'zak_gen_03',
    questionText:
      'Which metallic element gives Mars its distinctive rust-red surface color through iron oxide dust?',
    category: 'General Knowledge',
    difficulty: 'easy',
    answer: 'Iron',
    acceptedAnswers: ['iron', 'fe'],
    explanation:
      'Iron oxide (hematite/rust) covers much of the Martian regolith.',
  },
  {
    questionId: 'zak_gen_04',
    questionText:
      'What Latin phrase, literally translating to "seize the day", is attributed to the Roman poet Horace?',
    category: 'General Knowledge',
    difficulty: 'medium',
    answer: 'Carpe diem',
    acceptedAnswers: ['carpe diem'],
    explanation:
      'Horace wrote "Carpe diem, quam minimum credula postero" in Odes Book I in 23 BCE.',
  },
  {
    questionId: 'zak_spt_01',
    questionText:
      'In chess, what is the name of the special move in which the king moves two squares toward a rook and the rook jumps over to the square the king crossed?',
    category: 'Sports',
    difficulty: 'easy',
    answer: 'Castling',
    acceptedAnswers: ['castling', 'castle'],
    explanation:
      'Castling is the only move in standard chess where two pieces move simultaneously.',
  },
  {
    questionId: 'zak_spt_02',
    questionText:
      'Which Uzbek chess grandmaster became the youngest World Rapid Chess Champion in history in December 2021 at age 17?',
    category: 'Sports',
    difficulty: 'medium',
    answer: 'Nodirbek Abdusattorov',
    acceptedAnswers: ['nodirbek abdusattorov', 'abdusattorov'],
    explanation:
      'Nodirbek Abdusattorov defeated Magnus Carlsen and Ian Nepomniachtchi on his path to the 2021 FIDE World Rapid title.',
  },
  {
    questionId: 'zak_spt_03',
    questionText:
      'How many minutes long is a standard regulation football (soccer) match excluding stoppage time and extra time?',
    category: 'Sports',
    difficulty: 'easy',
    answer: '90',
    acceptedAnswers: ['90', '90 minutes'],
    explanation:
      'A regulation football match consists of two 45-minute halves totaling 90 minutes.',
  },
  {
    questionId: 'zak_art_01',
    questionText:
      'Located in Samarkand, what famous public square is framed by the Ulugh Beg, Sher-Dor, and Tilya-Kori madrasahs?',
    category: 'Art and Culture',
    difficulty: 'easy',
    answer: 'Registan',
    acceptedAnswers: ['registan', 'registan square'],
    explanation:
      'The Registan ("sandy place") is the architectural jewel of the Timurid Renaissance in Samarkand.',
  },
  {
    questionId: 'zak_art_02',
    questionText:
      'Which Italian Renaissance polymath painted "The School of Athens" in the Vatican Apostolic Palace, featuring Plato and Aristotle at the center?',
    category: 'Art and Culture',
    difficulty: 'medium',
    answer: 'Raphael',
    acceptedAnswers: ['raphael', 'raffaello sanzio'],
    explanation:
      'Raphael painted The School of Athens between 1509 and 1511 as a celebration of classical philosophy and inquiry.',
  },
  {
    questionId: 'zak_art_03',
    questionText:
      'Which 16th-century painting technique, meaning "smoke" in Italian, uses imperceptible gradations of light and shadow as mastered by Leonardo da Vinci?',
    category: 'Art and Culture',
    difficulty: 'hard',
    answer: 'Sfumato',
    acceptedAnswers: ['sfumato'],
    explanation:
      'Sfumato creates soft, smoky transitions without harsh outlines, famously seen on the Mona Lisa.',
  },
];
