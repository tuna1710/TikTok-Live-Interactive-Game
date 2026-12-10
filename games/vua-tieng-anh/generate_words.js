const fs = require('fs');
const path = require('path');

// Normalize and load English question files into vua-tieng-anh server format
const dataDir = path.join(__dirname, 'data');
const unscrambleFile = path.join(dataDir, 'unscramble.json');
const fillBlankFile = path.join(dataDir, 'fill_blank.json');
const idiomsFile = path.join(dataDir, 'idioms.json');

// We can create a unified words.json or load them dynamically
let allEnglishWords = [];
try {
  if (fs.existsSync(unscrambleFile)) {
    const raw = JSON.parse(fs.readFileSync(unscrambleFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        word: item.answer,
        scrambled: item.scrambled,
        hint: item.hint || 'Giải mã từ tiếng Anh',
        level: item.level || 'medium',
        type: 'unscramble'
      });
    }
  }
  if (fs.existsSync(fillBlankFile)) {
    const raw = JSON.parse(fs.readFileSync(fillBlankFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        word: item.answer,
        scrambled: item.question,
        hint: `Điền từ khuyết: ${item.hint || ''} (Đáp án: ${item.answer})`,
        level: item.level || 'medium',
        type: 'fill_blank'
      });
    }
  }
  if (fs.existsSync(idiomsFile)) {
    const raw = JSON.parse(fs.readFileSync(idiomsFile, 'utf8'));
    for (const item of raw) {
      allEnglishWords.push({
        word: item.phrase,
        scrambled: item.phrase.split('').join(' - '),
        hint: `Thành ngữ: ${item.meaning} - Ví dụ: ${item.example}`,
        level: item.level || 'hard',
        type: 'idiom'
      });
    }
  }
  
  if (allEnglishWords.length === 0) {
    allEnglishWords.push({ word: 'APPLE', scrambled: 'P - P - A - L - E', hint: 'Quả táo', level: 'easy', type: 'unscramble' });
  }

  fs.writeFileSync(path.join(dataDir, 'words.json'), JSON.stringify(allEnglishWords, null, 2), 'utf8');
  console.log(`Successfully generated words.json with ${allEnglishWords.length} English questions.`);
} catch (e) {
  console.error('Error generating English words.json:', e);
}
