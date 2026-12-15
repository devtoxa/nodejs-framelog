import fs from 'fs';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';

const MODEL = 'qwen2.5vl:3b';
const OLLAMA_URL = 'http://localhost:11434/api/chat';

// 1. FFmpeg로 영상에서 일정 간격(예: 5초마다 1장)으로 프레임 추출
function extractFrames(videoPath, outputDir, fps = 0.2) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    ffmpeg(videoPath)
      .outputOptions([
        `-vf fps=${fps},scale=640:-1` // 5초당 1프레임(1/5=0.2), CPU 속도 최적화를 위해 가로 640px 리사이즈
      ])
      .output(path.join(outputDir, 'frame_%03d.jpg'))
      .on('end', () => {
        const files = fs.readdirSync(outputDir)
          .filter(f => f.endsWith('.jpg'))
          .sort()
          .map(f => path.join(outputDir, f));
        resolve(files);
      })
      .on('error', reject)
      .run();
  });
}

// 2. 개별 이미지 프레임 분석
async function analyzeFrame(imagePath, timestampSec) {
  const imageBase64 = fs.readFileSync(imagePath, { encoding: 'base64' });

  const res = await fetch(OLLAMA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      messages: [{
        role: 'user',
        content: '이 화면에서 일어나는 핵심 상황이나 보이는 텍스트를 한국어 1문장으로 간결하게 설명해줘.',
        images: [imageBase64]
      }]
    })
  });

  const data = await res.json();
  if (!res.ok || !data.message) throw new Error(JSON.stringify(data));
  return `[${timestampSec}초] ${data.message.content.trim()}`;
}

// 3. 프레임 설명들을 모아 전체 영상 최종 요약
async function summarizeTimeline(frameLogs) {
  const res = await fetch(OLLAMA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, // 텍스트 전용 모델(예: qwen2.5:3b)이 있다면 교체 시 더 빠름
      stream: false,
      format: 'json',
      messages: [{
        role: 'user',
        content: `다음은 동영상의 시간대별 화면 분석 로그입니다. 전체 내용을 종합해서 JSON으로 요약해줘.
형식: {"category": "영상 주제 분류", "title": "한 줄 제목", "summary": "전체 흐름 3줄 요약"}

로그:
${frameLogs.join('\n')}`
      }]
    })
  });

  const data = await res.json();
  return JSON.parse(data.message.content);
}

// 실행 메인 함수
async function summarizeVideo(videoPath) {
  const tempDir = './temp_frames';
  const intervalSec = 1; // 5초 간격

  console.log('1. 영상 프레임 추출 중...');
  const frames = await extractFrames(videoPath, tempDir, 1 / intervalSec);
  console.log(`총 ${frames.length}개 프레임 추출 완료.`);

  console.log('2. 프레임별 화면 분석 중 (CPU 처리)...');
  const logs = [];
  for (let i = 0; i < frames.length; i++) {
    const log = await analyzeFrame(frames[i], i * intervalSec);
    console.log('  ->', log);
    logs.push(log);
  }

  console.log('3. 전체 영상 요약 생성 중...');
  const finalSummary = await summarizeTimeline(logs);
  console.log('\n=== 최종 영상 요약 ===\n', finalSummary);
}

summarizeVideo('./sample.mp4').catch(console.error);