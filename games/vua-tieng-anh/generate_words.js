const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, 'data');

// High engagement English Speed Quiz questions (Multiple Choice & Fill in the Blank)
const englishQuizQuestions = [
  {
    id: 1,
    word: "B",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Question: What is the synonym of 'Happy'?\nOptions:\nA. Sad\nB. Joyful\nC. Angry\nD. Tired",
    options: ["A. Sad", "B. Joyful", "C. Angry", "D. Tired"],
    answerKey: "B"
  },
  {
    id: 2,
    word: "IN",
    category: "Điền Từ Khuyết (Fill in the Blank)",
    hint: "Question: I am interested _____ learning English.\nOptions:\nA. on\nB. at\nC. in\nD. with",
    options: ["A. on", "B. at", "C. in", "D. with"],
    answerKey: "C"
  },
  {
    id: 3,
    word: "A",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Question: Which word means 'Cái ô / Dù'?\nOptions:\nA. Umbrella\nB. Computer\nC. Elephant\nD. Banana",
    options: ["A. Umbrella", "B. Computer", "C. Elephant", "D. Banana"],
    answerKey: "A"
  },
  {
    id: 4,
    word: "GOES",
    category: "Điền Từ Khuyết (Fill in the Blank)",
    hint: "Question: She _____ to the gym every morning.\nOptions:\nA. go\nB. going\nC. goes\nD. gone",
    options: ["A. go", "B. going", "C. goes", "D. gone"],
    answerKey: "C"
  },
  {
    id: 5,
    word: "B",
    category: "Thành Ngữ Tiếng Anh (Idioms)",
    hint: "Question: What does 'Piece of cake' mean?\nOptions:\nA. Khó khăn\nB. Dễ như ăn bánh\nC. Đắt đỏ\nD. Mệt mỏi",
    options: ["A. Khó khăn", "B. Dễ như ăn bánh", "C. Đắt đỏ", "D. Mệt mỏi"],
    answerKey: "B"
  },
  {
    id: 6,
    word: "D",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Question: What is the opposite of 'Fast'?\nOptions:\nA. Quick\nB. Rapid\nC. Swift\nD. Slow",
    options: ["A. Quick", "B. Rapid", "C. Swift", "D. Slow"],
    answerKey: "D"
  },
  {
    id: 7,
    word: "FOR",
    category: "Điền Từ Khuyết (Fill in the Blank)",
    hint: "Question: He has lived in Hanoi _____ 5 years.\nOptions:\nA. since\nB. for\nC. in\nD. at",
    options: ["A. since", "B. for", "C. in", "D. at"],
    answerKey: "B"
  },
  {
    id: 8,
    word: "A",
    category: "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    hint: "Question: Choose the correct spelling:\nOptions:\nA. Beautiful\nB. Beautifull\nC. Byutiful\nD. Beautifuly",
    options: ["A. Beautiful", "B. Beautifull", "C. Byutiful", "D. Beautifuly"],
    answerKey: "A"
  },
  {
    id: 9,
    word: "C",
    category: "Thành Ngữ Tiếng Anh (Idioms)",
    hint: "Question: What does 'Under the weather' mean?\nOptions:\nA. Trời đang mưa\nB. Cảm thấy rất vui\nC. Cảm thấy mệt mỏi, không khỏe\nD. Đi du lịch",
    options: ["A. Trời đang mưa", "B. Cảm thấy rất vui", "C. Cảm thấy mệt mỏi, không khỏe", "D. Đi du lịch"],
    answerKey: "C"
  },
  {
    id: 10,
    word: "WOULD",
    category: "Điền Từ Khuyết (Fill in the Blank)",
    hint: "Question: If I were you, I _____ accept that offer.\nOptions:\nA. will\nB. would\nC. can\nD. shall",
    options: ["A. will", "B. would", "C. can", "D. shall"],
    answerKey: "B"
  }
];

try {
  fs.writeFileSync(path.join(dataDir, 'words.json'), JSON.stringify(englishQuizQuestions, null, 2), 'utf8');
  console.log(`Successfully generated English Quiz words.json with ${englishQuizQuestions.length} questions.`);
} catch (e) {
  console.error('Error generating words.json:', e);
}
