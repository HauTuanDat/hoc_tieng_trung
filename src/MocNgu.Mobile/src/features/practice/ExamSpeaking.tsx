import React, { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { Action } from './ExamRoom';
import { ExamAudio, stopExamAudio } from './ExamAudio';
import { durationText } from './examEngine';
import { s } from './examStyles';

const prompts = [
  ['请介绍一下你最喜欢的地方。','你喜欢一个人学习还是和朋友一起学习？为什么？','说说你上个周末做了什么。'],
  ['你怎样安排每天的学习时间？','介绍一次你帮助别人的经历。','如果朋友来你的家乡，你会带他去哪儿？'],
  ['你认为在网上上课有哪些好处和不足？','请谈一谈你对团队合作的看法。','说说一次改变你生活习惯的经历。'],
  ['如何在发展旅游业的同时保护当地文化？','请谈谈人工智能对学习方式的影响。','公共图书馆在数字时代应该发挥怎样的作用？'],
];

export function ExamSpeaking({level}: {level:number}) {
  useKeepAwake();
  const [index,setIndex] = useState(0);
  const [stage,setStage] = useState<'idle'|'starting'|'prepare'|'record'|'saving'|'done'>('idle');
  const [seconds,setSeconds] = useState(0);
  const [uri,setUri] = useState<string|null>(null);
  const [error,setError] = useState('');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer(uri);
  const version = useRef(0);
  const recording = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const limit = level < 5 ? 60 : 90;
  const prompt = prompts[level-3][index];

  function countdown(n:number, done:()=>void) {
    const deadline = Date.now()+n*1000;
    setSeconds(n);
    timer.current = setInterval(() => {
      const left = Math.max(0,Math.ceil((deadline-Date.now())/1000));
      setSeconds(left);
      if (!left) { if (timer.current) clearInterval(timer.current); done(); }
    },250);
  }

  useEffect(() => {
    const cancel = () => {
      version.current++;
      if (timer.current) clearInterval(timer.current);
      if (recording.current) {
        recording.current=false;
        void recorder.stop().catch(()=>{});
      }
      void setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{});
    };
    const sub = AppState.addEventListener('change',state => {
      if (state === 'background') { cancel(); setStage('idle'); setError('Đã ngắt phiên khi rời ứng dụng. Hãy thử lại.'); }
    });
    return () => { sub.remove(); cancel(); };
  },[recorder]);

  async function finish() {
    if (!recording.current) return;
    const token=version.current;
    recording.current=false;
    if (timer.current) clearInterval(timer.current);
    setStage('saving');
    try {
      await recorder.stop();
      if (version.current!==token) return;
      if (!recorder.uri) throw new Error();
      setUri(recorder.uri);
      setStage('done');
    } catch {
      if (version.current===token) { setError('Không lưu được âm thanh.'); setStage('idle'); }
    } finally {
      await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{});
    }
  }
  async function start() {
    const token=++version.current;
    setError(''); setStage('starting'); stopExamAudio(); player.pause();
    try {
      const permission=await requestRecordingPermissionsAsync();
      if (version.current!==token) return;
      if (!permission.granted) throw new Error();
      await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true});
      if (version.current!==token) return;
      await recorder.prepareToRecordAsync();
      if (version.current!==token) return;
      setStage('prepare');
      countdown(15,()=>{
        if (version.current!==token) return;
        try {
          recorder.record();
          recording.current=true;
          setStage('record');
          countdown(limit,()=>void finish());
        } catch {
          setError('Không bắt đầu được ghi âm.');
          setStage('idle');
          void setAudioModeAsync({allowsRecording:false}).catch(()=>{});
        }
      });
    } catch {
      if (version.current!==token) return;
      setError('Kiểm tra quyền micro và thiết bị ghi âm rồi thử lại.');
      setStage('idle');
      await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{});
    }
  }
  const idle=stage==='idle'||stage==='done';
  return <View style={s.panel}>
    <Text style={s.accent}>LUYỆN NÓI   /   HSK {level}   ·   {index+1}/3</Text>
    <Text style={s.question}>{prompt}</Text>
    <Text style={s.small}>Bài bổ trợ · Chuẩn bị 15 giây rồi tự ghi tối đa {limit} giây. Nghe lại ngay trong phiên. Không tải bản ghi lên máy chủ.</Text>
    {!!error && <Text style={s.bad}>{error}</Text>}
    {idle ? <>
      <ExamAudio text={prompt} label="Nghe đề" />
      {uri && <Action secondary label="Nghe lại bài nói" onPress={()=>{stopExamAudio(); void player.seekTo(0).then(()=>player.play()).catch(()=>setError('Chưa phát được bản ghi.'));}} />}
      <Action label={uri?'Ghi lại':'Bắt đầu chuẩn bị và ghi âm'} onPress={()=>void start()} />
      <Action secondary label="Đổi câu hỏi" onPress={()=>{stopExamAudio();player.pause();setUri(null);setError('');setIndex((index+1)%3);setStage('idle');}} />
    </> : <>
      <Text style={s.title}>{stage==='record'?'Đang ghi âm':stage==='prepare'?'Chuẩn bị':'Đang xử lý…'}</Text>
      {(stage==='record'||stage==='prepare') && <Text style={s.hero}>{durationText(seconds)}</Text>}
      {stage==='record' && <Action label="Kết thúc ghi âm" onPress={()=>void finish()} />}
    </>}
  </View>;
}
