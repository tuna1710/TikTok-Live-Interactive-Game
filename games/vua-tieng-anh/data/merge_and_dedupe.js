#!/usr/bin/env node
/**
 * Script gộp, kiểm tra lỗi, chuẩn hóa và xóa trùng câu hỏi cho game Vua Tiếng Anh.
 * Chạy thủ công khi bạn thêm file batch mới (ví dụ: batch_words_1.json, batch_listening.json...):
 *   node data/merge_and_dedupe.js
 * Tùy chọn:
 *   node data/merge_and_dedupe.js --clean   (xóa các file batch_*.json sau khi đã gộp xong)
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = __dirname;
const TARGET_FILES = ['words.json', 'unscramble.json', 'fill_blank.json', 'idioms.json'];
const CLEAN_BATCHES = process.argv.includes('--clean');

function readJsonSafe(filePath) {
  try {
    let raw = fs.readFileSync(filePath, 'utf8').trim();
    if (raw.startsWith('```')) {
      raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn(`⚠️  Bỏ qua ${path.basename(filePath)}: nội dung không phải mảng JSON [].`);
      return [];
    }
    return parsed;
  } catch (err) {
    console.error(`❌ Lỗi đọc JSON ${path.basename(filePath)}: ${err.message}`);
    return [];
  }
}

function normKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function shuffleLetters(word) {
  const letters = word.replace(/\s+/g, '').split('');
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  return letters.join(' - ');
}

function detectTarget(item, sourceName) {
  if (!item || typeof item !== 'object') return null;
  if (item.phrase && item.meaning) return 'idioms.json';
  if (item.question && Array.isArray(item.options) && item.answer) return 'fill_blank.json';
  if (item.answer && !Array.isArray(item.options)) return 'unscramble.json';
  if (item.word || item.questionType === 'listening') return 'words.json';

  if (sourceName.includes('idiom')) return 'idioms.json';
  if (sourceName.includes('fill')) return 'fill_blank.json';
  if (sourceName.includes('unscramble')) return 'unscramble.json';
  if (sourceName.includes('word') || sourceName.includes('listen')) return 'words.json';
  return null;
}

function normalizeOptionalMeta(target, item) {
  const phonetic = String(item.phonetic || item.ipa || '').trim();
  const meaning = String(item.meaning || '').trim();
  const example = String(item.example || '').trim();
  if (phonetic) target.phonetic = phonetic;
  if (meaning) target.meaning = meaning;
  if (example) target.example = example;
  return target;
}

function validateAndNormalize(targetFile, item) {
  if (!item || typeof item !== 'object') return { ok: false, reason: 'Không phải object' };

  if (targetFile === 'words.json') {
    const isListening = String(item.questionType || '').toLowerCase() === 'listening';
    if (isListening) {
      const word = String(item.word || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
      if (word.length < 2) return { ok: false, reason: 'Listening thiếu word hợp lệ' };
      const out = normalizeOptionalMeta({
        questionType: 'listening',
        word,
        category: String(item.category || 'Nghe & Viết Từ Tiếng Anh (Listening)').trim(),
        hint: String(item.hint || 'Nghe máy đọc và gõ lại từ tiếng Anh vừa nghe!').trim()
      }, item);
      return { ok: true, key: `listen:${word}`, item: out };
    }

    const hint = String(item.hint || '').trim();
    const options = Array.isArray(item.options) ? item.options.map(o => String(o).trim()).filter(Boolean) : [];
    const answerKey = String(item.answerKey || item.word || '').trim().toUpperCase().slice(0, 1);
    if (!hint || options.length < 2 || !['A', 'B', 'C', 'D'].includes(answerKey)) {
      return { ok: false, reason: 'Trắc nghiệm words.json thiếu hint/options/answerKey (A-D)' };
    }
    const out = normalizeOptionalMeta({
      word: answerKey,
      category: String(item.category || 'Trắc Nghiệm Tốc Độ (A/B/C/D)').trim(),
      hint,
      options,
      answerKey
    }, item);
    return { ok: true, key: `quiz:${normKey(hint)}`, item: out };
  }

  if (targetFile === 'unscramble.json') {
    const answer = String(item.answer || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    const hint = String(item.hint || '').trim();
    if (answer.length < 2 || !hint) {
      return { ok: false, reason: 'unscramble.json thiếu answer hoặc hint' };
    }
    const scrambled = String(item.scrambled || '').trim() || shuffleLetters(answer);
    const out = normalizeOptionalMeta({
      scrambled,
      answer,
      hint,
      level: String(item.level || 'medium').trim().toLowerCase()
    }, item);
    return { ok: true, key: `uns:${answer}`, item: out };
  }

  if (targetFile === 'fill_blank.json') {
    const question = String(item.question || '').trim();
    const options = Array.isArray(item.options) ? item.options.map(o => String(o).trim()).filter(Boolean) : [];
    const answer = String(item.answer || '').trim();
    if (!question || options.length < 2 || !answer) {
      return { ok: false, reason: 'fill_blank.json thiếu question/options/answer' };
    }
    const hasMatch = options.some(o => normKey(o) === normKey(answer));
    if (!hasMatch) {
      return { ok: false, reason: `fill_blank.json answer "${answer}" không nằm trong options` };
    }
    const out = normalizeOptionalMeta({
      question,
      options,
      answer,
      hint: String(item.hint || '').trim(),
      level: String(item.level || 'medium').trim().toLowerCase()
    }, item);
    return { ok: true, key: `fb:${normKey(question)}`, item: out };
  }

  if (targetFile === 'idioms.json') {
    const phrase = String(item.phrase || '').trim();
    const meaning = String(item.meaning || '').trim();
    if (!phrase || !meaning) {
      return { ok: false, reason: 'idioms.json thiếu phrase hoặc meaning' };
    }
    const out = normalizeOptionalMeta({
      phrase,
      meaning,
      example: String(item.example || '').trim(),
      level: String(item.level || 'medium').trim().toLowerCase()
    }, item);
    return { ok: true, key: `idiom:${normKey(phrase)}`, item: out };
  }

  return { ok: false, reason: 'Target không hợp lệ' };
}

function main() {
  const allFiles = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
  const batchFiles = allFiles.filter(f => !TARGET_FILES.includes(f));

  const buckets = {
    'words.json': [],
    'unscramble.json': [],
    'fill_blank.json': [],
    'idioms.json': []
  };
  const seenKeys = new Set();
  let invalidCount = 0;
  let duplicateCount = 0;

  // 1. Đọc 4 file chính trước để giữ thứ tự ưu tiên
  for (const tf of TARGET_FILES) {
    const fp = path.join(DATA_DIR, tf);
    if (!fs.existsSync(fp)) continue;
    const rows = readJsonSafe(fp);
    for (const row of rows) {
      const res = validateAndNormalize(tf, row);
      if (!res.ok) {
        invalidCount++;
        continue;
      }
      if (seenKeys.has(res.key)) {
        duplicateCount++;
        continue;
      }
      seenKeys.add(res.key);
      buckets[tf].push(res.item);
    }
  }

  // 2. Đọc các file batch mới và tự động phân loại
  let batchAdded = 0;
  for (const bf of batchFiles) {
    const fp = path.join(DATA_DIR, bf);
    const rows = readJsonSafe(fp);
    for (const row of rows) {
      const target = detectTarget(row, bf.toLowerCase());
      if (!target) {
        invalidCount++;
        continue;
      }
      const res = validateAndNormalize(target, row);
      if (!res.ok) {
        invalidCount++;
        continue;
      }
      if (seenKeys.has(res.key)) {
        duplicateCount++;
        continue;
      }
      seenKeys.add(res.key);
      buckets[target].push(res.item);
      batchAdded++;
    }
  }

  // 3. Đánh lại ID chuẩn và ghi file
  const formatId = (tf, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    if (tf === 'words.json') return idx + 1;
    if (tf === 'unscramble.json') return `uns_${num}`;
    if (tf === 'fill_blank.json') return `fb_${num}`;
    return `idiom_${num}`;
  };

  for (const tf of TARGET_FILES) {
    const finalArr = buckets[tf].map((item, idx) => ({
      id: formatId(tf, idx),
      ...item
    }));
    fs.writeFileSync(path.join(DATA_DIR, tf), JSON.stringify(finalArr, null, 2) + '\n', 'utf8');
  }

  if (CLEAN_BATCHES && batchFiles.length > 0) {
    for (const bf of batchFiles) {
      fs.unlinkSync(path.join(DATA_DIR, bf));
    }
  }

  console.log('====================================================');
  console.log('✅ HOÀN TẤT KIỂM TRA, XÓA TRÙNG & GỘP DỮ LIỆU ANH NGỮ');
  console.log(`   - File batch đã quét : ${batchFiles.length} (${batchFiles.join(', ') || 'không có'})`);
  console.log(`   - Câu mới hợp lệ     : +${batchAdded}`);
  console.log(`   - Câu trùng đã xóa   : ${duplicateCount}`);
  console.log(`   - Câu lỗi bỏ qua     : ${invalidCount}`);
  console.log('   - Tổng số câu hiện tại:');
  for (const tf of TARGET_FILES) {
    console.log(`     • ${tf.padEnd(16)}: ${buckets[tf].length} câu`);
  }
  console.log('====================================================');
}

main();
