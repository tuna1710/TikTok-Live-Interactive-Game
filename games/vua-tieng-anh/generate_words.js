const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, 'data');
const unscrambleFile = path.join(dataDir, 'unscramble.json');
const fillBlankFile = path.join(dataDir, 'fill_blank.json');
const idiomsFile = path.join(dataDir, 'idioms.json');

let allEnglishWords = [];
let idCounter = 1;

try {
  if (fs.existsSync(unscrambleFile)) {
    const raw = JSON.parse(fs.readFileSync(unscrambleFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        id: idCounter++,
        word: (item.answer || '').toUpperCase().trim(),
        category: 'Đảo Chữ Tiếng Anh (Unscramble)',
        hint: `Gợi ý: ${item.hint} | Chữ xáo trộn: ${item.scrambled}`
      });
    }
  }
  if (fs.existsSync(fillBlankFile)) {
    const raw = JSON.parse(fs.readFileSync(fillBlankFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        id: idCounter++,
        word: (item.answer || '').toUpperCase().trim(),
        category: 'Điền Từ Khuyết (Fill in the Blank)',
        hint: `Câu hỏi: ${item.question} | Gợi ý: ${item.hint}`
      });
    }
  }
  if (fs.existsSync(idiomsFile)) {
    const raw = JSON.parse(fs.readFileSync(idiomsFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        id: idCounter++,
        word: (item.phrase || '').toUpperCase().trim(),
        category: 'Thành Ngữ Tiếng Anh (Idioms)',
        hint: `Ý nghĩa: ${item.meaning} | Ví dụ: ${item.example}`
      });
    }
  }
  
  if (allEnglishWords.length === 0) {
    allEnglishWords.push({
      id: 1,
      word: 'APPLE',
      category: 'Đảo Chữ Tiếng Anh',
      hint: 'Quả táo'
    });
  }

  fs.writeFileSync(path.join(dataDir, 'words.json'), JSON.stringify(allEnglishWords, null, 2), 'utf8');
  console.log(`Successfully generated valid words.json with ${allEnglishWords.length} questions.`);
} catch (e) {
  console.error('Error generating words.json:', e);
}
