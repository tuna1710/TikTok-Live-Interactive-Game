import os
import json
import google.genai as genai

# Initialize Gemini client
# Assumes GEMINI_API_KEY environment variable is set, or user can pass it.
# We will check for GEMINI_API_KEY.
api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    print("WARNING: GEMINI_API_KEY environment variable not set. Using mock generation or please set it.")

client = genai.Client(api_key=api_key) if api_key else None

def generate_questions_for_topic(topic_type, count=5):
    prompt = f"""
    Bạn là một chuyên gia sáng tạo nội dung giáo dục tiếng Anh cho người Việt.
    Hãy tạo ra {count} câu hỏi đố chữ tiếng Anh mới cho loại '{topic_type}'.
    Trả về kết quả DƯỚI DẠNG MỘT MẢNG JSON thuần túy (không có markdown code block như ```json, chỉ trả về JSON array).
    Cấu trúc JSON mỗi phần tử tùy thuộc vào topic_type:
    - Nếu topic_type là 'unscramble': [{{"id": "uns_XXX", "scrambled": "A - B - C", "answer": "WORD", "hint": "Gợi ý tiếng Việt", "level": "easy/medium/hard"}}]
    - Nếu topic_type is 'fill_blank': [{{"id": "fb_XXX", "question": "Sentence with ___ blank", "options": ["a", "b", "c", "d"], "answer": "correct", "hint": "Gợi ý", "level": "easy/medium/hard"}}]
    - Nếu topic_type is 'idioms': [{{"id": "idiom_XXX", "phrase": "Idiom phrase", "meaning": "Ý nghĩa tiếng Việt", "example": "Example sentence", "level": "medium/hard"}}]
    Đảm bảo các ID không trùng lặp (dùng số ngẫu nhiên 3 chữ số cho XXX) và chưa từng xuất hiện.
    """
    
    if not client:
        print("No Gemini client available. Please set GEMINI_API_KEY.")
        return []

    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        text = response.text.strip()
        # Clean markdown if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
            text = text.strip()
        
        new_items = json.loads(text)
        return new_items
    except Exception as e:
        print(f"Error generating questions: {e}")
        return []

def enrich_database():
    data_dir = "data"
    topics = {
        "unscramble": "unscramble.json",
        "fill_blank": "fill_blank.json",
        "idioms": "idioms.json"
    }

    for topic_type, filename in topics.items():
        filepath = os.path.join(data_dir, filename)
        existing = []
        if os.path.exists(filepath):
            with open(filepath, "r", encoding="utf-8") as f:
                existing = json.load(f)
        
        print(f"Generating new questions for {topic_type}...")
        new_q = generate_questions_for_topic(topic_type, count=3)
        if new_q:
            # Avoid duplicate IDs
            existing_ids = {q["id"] for q in existing}
            filtered = [q for q in new_q if q["id"] not in existing_ids]
            
            existing.extend(filtered)
            with open(filepath, "w", encoding="utf-8") as f:
                json.dump(existing, f, ensure_ascii=False, indent=2)
            print(f"Successfully added {len(filtered)} new questions to {filename}!")
        else:
            print(f"No new questions added for {topic_type}.")

if __name__ == "__main__":
    enrich_database()
