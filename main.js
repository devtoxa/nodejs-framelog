import fs from 'fs';

async function analyzeImage(imagePath) {
    if (!fs.existsSync(imagePath)) {
        throw new Error(`이미지 파일을 찾을 수 없습니다: ${imagePath}`);
    }

    const imageBase64 = fs.readFileSync(imagePath, { encoding: 'base64' });

    const response = await fetch('http://localhost:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: 'qwen2.5vl:3b',
            stream: false,
            format: 'json',
            messages: [
                {
                    role: 'user',
                    content: `이 이미지를 분석해서 다음 JSON 형식으로만 답해줘.
{
  "category": "이미지를 분석해서 판단해 카데고리를 분류",
  "summary": "이미지 핵심 내용 한 줄 요약",
  "keywords": ["핵심키워드1", "핵심키워드2"]
}`,
                    images: [imageBase64]
                }
            ]
        })
    });

    const data = await response.json();

    // Ollama가 에러를 반환한 경우 원인 출력
    if (!response.ok || !data.message) {
        throw new Error(`Ollama API 오류 (${response.status}): ${JSON.stringify(data)}`);
    }

    return JSON.parse(data.message.content);
}

analyzeImage('./sample.png')
    .then(result => console.log('분석 결과:', result))
    .catch(err => console.error('에러:', err.message));