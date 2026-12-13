#!/usr/bin/env node
/**
 * Script tự động ghép nhiều file JSON (100-200 từ/file) thành 1 file day_XX.json hoàn chỉnh:
 * - Kiểm tra lỗi JSON & trường bắt buộc (word, category, hint)
 * - Loại bỏ câu gợi ý bị lộ nguyên đáp án
 * - Xóa trùng nội bộ & xóa trùng với toàn bộ các gói đã có (words.json, day_1..day_21)
 * - Chuẩn hóa IN HOA cho word, gắn đúng "pack", đánh lại id liên tục
 *
 * Cách dùng:
 *   node data/packs/merge_and_dedupe.js <pack_id> <thư_mục_chứa_các_file_nhỏ>
 * Ví dụ:
 *   node data/packs/merge_and_dedupe.js day_18 ./data/packs/batches_day_18
 */

const fs = require('fs');
const path = require('path');

const packId = process.argv[2];
const inputDirArg = process.argv[3];

if (!packId || !inputDirArg) {
  console.log('❌ Thiếu tham số!');
  console.log('👉 Cách dùng: node data/packs/merge_and_dedupe.js <pack_id> <thư_mục_chứa_các_file_nhỏ>');
  console.log('👉 Ví dụ:    node data/packs/merge_and_dedupe.js day_18 ./data/packs/batches_day_18');
  process.exit(1);
}

const packsDir = __dirname;
const dataDir = path.resolve(packsDir, '..');
const inputDir = path.resolve(process.cwd(), inputDirArg);
const outputFile = path.join(packsDir, `${packId}.json`);

if (!fs.existsSync(inputDir) || !fs.statSync(inputDir).isDirectory()) {
  console.error(`❌ Không tìm thấy thư mục: ${inputDir}`);
  process.exit(1);
}

function normalizeWordKey(word) {
  return String(word || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

// 1. Nạp danh sách từ đã tồn tại ở các gói khác để tránh trùng lặp
const existingWords = new Set();
const wordsJsonPath = path.join(dataDir, 'words.json');
if (fs.existsSync(wordsJsonPath)) {
  try {
    const arr = JSON.parse(fs.readFileSync(wordsJsonPath, 'utf-8'));
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (item?.word) existingWords.add(normalizeWordKey(item.word));
      }
    }
  } catch (err) {
    console.warn('⚠️ Không đọc được words.json:', err.message);
  }
}

for (const file of fs.readdirSync(packsDir)) {
  if (!file.endsWith('.json') || file === `${packId}.json`) continue;
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf-8'));
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (item?.word) existingWords.add(normalizeWordKey(item.word));
      }
    }
  } catch (_) {}
}

console.log(`📚 Đã nạp ${existingWords.size} từ từ các gói hiện có để chống trùng.`);

// 2. Đọc tất cả file JSON trong thư mục batch
const batchFiles = fs
  .readdirSync(inputDir)
  .filter(f => f.toLowerCase().endsWith('.json'))
  .sort();

if (batchFiles.length === 0) {
  console.error(`❌ Không có file .json nào trong ${inputDir}`);
  process.exit(1);
}

let totalRead = 0;
let invalidCount = 0;
let leakedHintCount = 0;
let dupExistingCount = 0;
let dupInternalCount = 0;

const seenInPack = new Set();
const cleanItems = [];

for (const file of batchFiles) {
  const fullPath = path.join(inputDir, file);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
  } catch (err) {
    console.error(`❌ Lỗi cú pháp JSON ở file ${file}: ${err.message}`);
    continue;
  }

  if (!Array.isArray(raw)) {
    console.error(`❌ File ${file} không phải mảng JSON [...]`);
    continue;
  }

  for (const item of raw) {
    totalRead++;
    const word = normalizeWordKey(item?.word);
    const category = String(item?.category || '').trim() || 'Đời Sống';
    const hint = String(item?.hint || '').trim();

    if (!word || !hint || word.length < 2) {
      invalidCount++;
      continue;
    }

    // Kiểm tra gợi ý có vô tình chứa nguyên đáp án không
    if (hint.toUpperCase().includes(word)) {
      leakedHintCount++;
      continue;
    }

    if (existingWords.has(word)) {
      dupExistingCount++;
      continue;
    }

    if (seenInPack.has(word)) {
      dupInternalCount++;
      continue;
    }

    seenInPack.add(word);
    cleanItems.push({
      id: cleanItems.length + 1,
      word,
      category,
      hint,
      pack: packId,
    });
  }
}

fs.writeFileSync(outputFile, JSON.stringify(cleanItems, null, 2) + '\n', 'utf-8');

console.log('====================================================');
console.log(`✅ Đã xuất file: ${outputFile}`);
console.log(`📥 Tổng câu đọc vào:        ${totalRead}`);
console.log(`⚠️ Câu thiếu/lỗi trường:    ${invalidCount}`);
console.log(`🚫 Gợi ý bị lộ đáp án:      ${leakedHintCount}`);
console.log(`♻️ Trùng với gói cũ:        ${dupExistingCount}`);
console.log(`♻️ Trùng nội bộ các batch:  ${dupInternalCount}`);
console.log(`🎯 Tổng câu SẠCH cuối cùng: ${cleanItems.length}`);
console.log('====================================================');
