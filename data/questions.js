const TENSE_OPTIONS = [
  { group: 'Present Tenses', options: ['Simple Present', 'Present Continuous', 'Present Perfect', 'Present Perfect Continuous'] },
  { group: 'Past Tenses', options: ['Simple Past', 'Past Continuous', 'Past Perfect', 'Past Perfect Continuous'] },
  { group: 'Future Tenses', options: ['Simple Future', 'Future Continuous', 'Future Perfect', 'Future Perfect Continuous'] }
];

const PART1_QUESTIONS = [
  { id: 't1', sentence: 'The editorial team reviews every submitted manuscript before final publication.', answer: 'Simple Present' },
  { id: 't2', sentence: 'The engineers are calibrating the navigation sensors for tomorrow\'s launch.', answer: 'Present Continuous' },
  { id: 't3', sentence: 'The museum acquired two rare medieval manuscripts at last week\'s auction.', answer: 'Simple Past' },
  { id: 't4', sentence: 'By nine o\'clock, the courier had already delivered all urgent packages.', answer: 'Past Perfect' },
  { id: 't5', sentence: 'The university will announce the scholarship results next Monday morning.', answer: 'Simple Future' },
  { id: 't6', sentence: 'The committee has already approved the revised budget for the laboratory.', answer: 'Present Perfect' },
  { id: 't7', sentence: 'At midnight, the night shift operators were still monitoring the power grid.', answer: 'Past Continuous' },
  { id: 't8', sentence: 'Meera has been practicing her keynote presentation since early morning.', answer: 'Present Perfect Continuous' },
  { id: 't9', sentence: 'By next Friday, the contractors will have finished the entire bridge renovation.', answer: 'Future Perfect' },
  { id: 't10', sentence: 'For nearly five months, the team had been designing the prototype in secret.', answer: 'Past Perfect Continuous' },
  { id: 't11', sentence: 'This time tomorrow, the delegates will be attending the opening ceremony.', answer: 'Future Continuous' },
  { id: 't12', sentence: 'By December, Professor Nair will have been teaching astrophysics here for twenty years.', answer: 'Future Perfect Continuous' },
  { id: 't13', sentence: 'Water boils at one hundred degrees Celsius under standard atmospheric pressure.', answer: 'Simple Present' },
  { id: 't14', sentence: 'Heavy rainfall delayed the regional train service across the valley yesterday.', answer: 'Simple Past' },
  { id: 't15', sentence: 'More students are enrolling in online technical courses this semester.', answer: 'Present Continuous' },
  { id: 't16', sentence: 'Several researchers have published groundbreaking findings on renewable batteries recently.', answer: 'Present Perfect' },
  { id: 't17', sentence: 'Before the inspection, the manager had carefully archived every financial ledger.', answer: 'Past Perfect' },
  { id: 't18', sentence: 'Our department will host an international workshop on cloud security in August.', answer: 'Simple Future' },
  { id: 't19', sentence: 'The technicians have been troubleshooting the server outage for three hours.', answer: 'Present Perfect Continuous' },
  { id: 't20', sentence: 'During the afternoon session, the delegates were debating the new trade policy.', answer: 'Past Continuous' },
  { id: 't21', sentence: 'At eight o\'clock tonight, the astronauts will be conducting a live broadcast.', answer: 'Future Continuous' },
  { id: 't22', sentence: 'Prior to the merger, both companies had been negotiating the terms for weeks.', answer: 'Past Perfect Continuous' },
  { id: 't23', sentence: 'By the end of this quarter, the company will have expanded into four cities.', answer: 'Future Perfect' },
  { id: 't24', sentence: 'She completed the security audit well ahead of the quarterly deadline.', answer: 'Simple Past' },
  { id: 't25', sentence: 'At five o\'clock, the volunteers will have been sorting relief supplies for six hours.', answer: 'Future Perfect Continuous' }
];

const PART2_QUESTIONS = [
  {
    id: 'v1',
    sentence: 'The chef prepares dinner.',
    options: [
      'Dinner is prepared by the chef.',
      'Dinner was prepared by the chef.',
      'Dinner is being prepared by the chef.',
      'Dinner has been prepared by the chef.'
    ],
    answerIndex: 0
  },
  {
    id: 'v2',
    sentence: 'She wrote a letter.',
    options: [
      'A letter is written by her.',
      'A letter was written by her.',
      'A letter had been written by her.',
      'A letter was being written by her.'
    ],
    answerIndex: 1
  },
  {
    id: 'v3',
    sentence: 'They are painting the house.',
    options: [
      'The house is painted by them.',
      'The house was being painted by them.',
      'The house is being painted by them.',
      'The house has been painted by them.'
    ],
    answerIndex: 2
  },
  {
    id: 'v4',
    sentence: 'The boy kicked the ball.',
    options: [
      'The ball was kicked by the boy.',
      'The ball is kicked by the boy.',
      'The ball was being kicked by the boy.',
      'The ball has been kicked by the boy.'
    ],
    answerIndex: 0
  },
  {
    id: 'v5',
    sentence: 'Rohan has completed the assignment.',
    options: [
      'The assignment had been completed by Rohan.',
      'The assignment is completed by Rohan.',
      'The assignment has been completed by Rohan.',
      'The assignment was completed by Rohan.'
    ],
    answerIndex: 2
  },
  {
    id: 'v6',
    sentence: 'The teacher will check the notebooks.',
    options: [
      'The notebooks would be checked by the teacher.',
      'The notebooks will be checked by the teacher.',
      'The notebooks will have been checked by the teacher.',
      'The notebooks are checked by the teacher.'
    ],
    answerIndex: 1
  },
  {
    id: 'v7',
    sentence: 'We were watching a movie.',
    options: [
      'A movie was watched by us.',
      'A movie is being watched by us.',
      'A movie was being watched by us.',
      'A movie had been watched by us.'
    ],
    answerIndex: 2
  },
  {
    id: 'v8',
    sentence: 'She had locked the door.',
    options: [
      'The door was locked by her.',
      'The door has been locked by her.',
      'The door had been locked by her.',
      'The door was being locked by her.'
    ],
    answerIndex: 2
  },
  {
    id: 'v9',
    sentence: 'He can solve this puzzle.',
    options: [
      'This puzzle could be solved by him.',
      'This puzzle can be solved by him.',
      'This puzzle is solved by him.',
      'This puzzle can have been solved by him.'
    ],
    answerIndex: 1
  },
  {
    id: 'v10',
    sentence: 'The gardener waters the plants.',
    options: [
      'The plants are watered by the gardener.',
      'The plants were watered by the gardener.',
      'The plants are being watered by the gardener.',
      'The plants have been watered by the gardener.'
    ],
    answerIndex: 0
  },
  {
    id: 'v11',
    sentence: 'Did you send the email?',
    options: [
      'Was the email sent by you?',
      'Is the email sent by you?',
      'Had the email been sent by you?',
      'Were the email sent by you?'
    ],
    answerIndex: 0
  },
  {
    id: 'v12',
    sentence: 'Open the window.',
    options: [
      'Let the window be opened.',
      'Let the window opened.',
      'The window is opened.',
      'Let the window to be opened.'
    ],
    answerIndex: 0
  },
  {
    id: 'v13',
    sentence: 'Someone stole my bicycle.',
    options: [
      'My bicycle is stolen.',
      'My bicycle was stolen.',
      'My bicycle had been stolen.',
      'My bicycle was being stolen.'
    ],
    answerIndex: 1
  },
  {
    id: 'v14',
    sentence: 'The police arrested the thief.',
    options: [
      'The thief is arrested by the police.',
      'The thief had been arrested by the police.',
      'The thief was arrested by the police.',
      'The thief has been arrested by the police.'
    ],
    answerIndex: 2
  },
  {
    id: 'v15',
    sentence: 'She will have finished the project.',
    options: [
      'The project will be finished by her.',
      'The project will have been finished by her.',
      'The project would have been finished by her.',
      'The project has been finished by her.'
    ],
    answerIndex: 1
  },
  {
    id: 'v16',
    sentence: 'You must obey the rules.',
    options: [
      'The rules must be obeyed by you.',
      'The rules should be obeyed by you.',
      'The rules must have been obeyed by you.',
      'The rules are obeyed by you.'
    ],
    answerIndex: 0
  },
  {
    id: 'v17',
    sentence: 'The mechanic is repairing the car.',
    options: [
      'The car is repaired by the mechanic.',
      'The car was being repaired by the mechanic.',
      'The car has been repaired by the mechanic.',
      'The car is being repaired by the mechanic.'
    ],
    answerIndex: 3
  },
  {
    id: 'v18',
    sentence: 'Who broke the vase?',
    options: [
      'By whom was the vase broken?',
      'By who was the vase broken?',
      'Whom was the vase broken by?',
      'By whom is the vase broken?'
    ],
    answerIndex: 0
  },
  {
    id: 'v19',
    sentence: 'They do not waste time.',
    options: [
      'Time was not wasted by them.',
      'Time is not wasted by them.',
      'Time is not being wasted by them.',
      'Time has not been wasted by them.'
    ],
    answerIndex: 1
  },
  {
    id: 'v20',
    sentence: 'My sister gave me a watch.',
    options: [
      'I was given a watch by my sister.',
      'I am given a watch by my sister.',
      'I had been given a watch by my sister.',
      'A watch is given to me by my sister.'
    ],
    answerIndex: 0
  }
];

const PART3_CONFIG = {
  id: 'linux_essay',
  title: 'Topic: Linux Operating System',
  prompt: 'Write everything you know about Linux as much as you can (architecture, kernel, commands, file system, permissions, distributions, shell scripting, networking, open-source benefits, etc.). The more meaningful content you write within the timer, the higher marks you earn.',
  durationSeconds: 600, // 10 minutes dedicated timer
  maxMarks: 20
};

/**
 * Computes Part 3 Linux Essay marks out of 20 based on meaningful word count.
 * Filters excessive single-word repetition so genuine writing is rewarded fairly.
 */
function scoreLinuxEssay(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { wordCount: 0, effectiveWordCount: 0, marks: 0 };
  }
  const words = text.split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
  const wordCount = words.length;
  if (wordCount === 0) {
    return { wordCount: 0, effectiveWordCount: 0, marks: 0 };
  }

  // Cap any single token to max 15 occurrences so copy-spam doesn't inflate score
  const freq = new Map();
  let effectiveWordCount = 0;
  for (const w of words) {
    const key = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key) continue;
    const count = (freq.get(key) || 0) + 1;
    freq.set(key, count);
    if (count <= 15) {
      effectiveWordCount += 1;
    }
  }

  // Up to 20 marks: 250 effective words = full 20/20, minimum 1 mark if >= 5 words
  const rawMarks = Math.round((effectiveWordCount / 250) * PART3_CONFIG.maxMarks);
  const marks = effectiveWordCount >= 5 ? Math.max(1, Math.min(PART3_CONFIG.maxMarks, rawMarks)) : 0;
  return { wordCount, effectiveWordCount, marks };
}

module.exports = {
  TENSE_OPTIONS,
  PART1_QUESTIONS,
  PART2_QUESTIONS,
  PART3_CONFIG,
  scoreLinuxEssay
};
