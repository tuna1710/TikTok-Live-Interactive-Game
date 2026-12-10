const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, 'data');

const englishQuizQuestions = [
  {
    id: 1,
    word: "B",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "What is the synonym of 'Happy'?",
    options: ["A. Sad", "B. Joyful", "C. Angry", "D. Tired"],
    answerKey: "B"
  },
  {
    id: 2,
    word: "C",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "I am interested _____ learning English.",
    options: ["A. on", "B. at", "C. in", "D. with"],
    answerKey: "C"
  },
  {
    id: 3,
    word: "A",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Which word means 'Cái ô / Dù'?",
    options: ["A. Umbrella", "B. Computer", "C. Elephant", "D. Banana"],
    answerKey: "A"
  },
  {
    id: 4,
    word: "C",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "She _____ to the gym every morning.",
    options: ["A. go", "B. going", "C. goes", "D. gone"],
    answerKey: "C"
  },
  {
    id: 5,
    word: "B",
    category: "Thành Ngữ Tiếng Anh (Idioms)",
    hint: "What does 'Piece of cake' mean?",
    options: ["A. Khó khăn", "B. Dễ như ăn bánh", "C. Đắt đỏ", "D. Mệt mỏi"],
    answerKey: "B"
  },
  {
    id: 6,
    word: "D",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "What is the opposite of 'Fast'?",
    options: ["A. Quick", "B. Rapid", "C. Swift", "D. Slow"],
    answerKey: "D"
  },
  {
    id: 7,
    word: "B",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "He has lived in Hanoi _____ 5 years.",
    options: ["A. since", "B. for", "C. in", "D. at"],
    answerKey: "B"
  },
  {
    id: 8,
    word: "A",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Choose the correct spelling:",
    options: ["A. Beautiful", "B. Beautifull", "C. Byutiful", "D. Beautifuly"],
    answerKey: "A"
  },
  {
    id: 9,
    word: "C",
    category: "Thành Ngữ Tiếng Anh (Idioms)",
    hint: "What does 'Under the weather' mean?",
    options: ["A. Trời đang mưa", "B. Cảm thấy rất vui", "C. Cảm thấy mệt mỏi, không khỏe", "D. Đi du lịch"],
    answerKey: "C"
  },
  {
    id: 10,
    word: "B",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "If I were you, I _____ accept that offer.",
    options: ["A. will", "B. would", "C. can", "D. shall"],
    answerKey: "B"
  }
];

try {
  fs.writeFileSync(path.join(dataDir, 'words.json'), JSON.stringify(englishQuizQuestions, null, 2), 'utf8');
  console.log(`Successfully generated clean words.json with ${englishQuizQuestions.length} questions.`);
} catch (e) {
  console.error('Error generating words.json:', e);
}
