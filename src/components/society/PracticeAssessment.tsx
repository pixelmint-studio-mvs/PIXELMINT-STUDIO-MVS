'use client';

import { useState } from 'react';

const practice = [
  {prompt:'A poster has a title, a date and a venue. Which change makes the title easiest to find?',choices:['Give every line the same size','Make the title larger and give it space','Add a different font to every line'],answer:1,reason:'Size and spacing establish a clear first reading point.'},
  {prompt:'A button label wraps when the interface is translated. What should you check first?',choices:['The layout with longer text at narrow widths','How to shorten every translation','Whether to hide the label'],answer:0,reason:'Testing real text at a narrow width shows whether the component can grow without clipping.'},
  {prompt:'Which detail makes a portfolio case study easier to evaluate?',choices:['A longer list of tools','More mockups of the same screen','A design decision, the reason for it and what changed'],answer:2,reason:'A decision and its outcome show how the designer approached the problem.'}
];

export function PracticeAssessment() {
  const [position,setPosition]=useState(0);
  const [answer,setAnswer]=useState<number|null>(null);
  const [checked,setChecked]=useState(false);
  const question=practice[position];
  function move(next:number) {setPosition(next);setAnswer(null);setChecked(false);}
  return <details className="society-practice-test"><summary>Try the entrance test format</summary>
    <div className="practice-test-content"><p>Three practice questions with explanations. Your answers stay in this browser session and do not affect admission.</p>
      {question ? <><fieldset key={position}><legend><small>Practice {position+1} / {practice.length}</small>{question.prompt}</legend>
        {question.choices.map((choice,index)=><label key={choice}><input type="radio" name="society-practice-answer" checked={answer===index} disabled={checked} onChange={()=>setAnswer(index)}/>{choice}</label>)}</fieldset>
        {checked && <p role="status"><strong>{answer===question.answer?'Correct.':'Suggested answer: '+question.choices[question.answer]+'.'}</strong> {question.reason}</p>}
        {checked?<button className="prog-button" onClick={()=>move(position+1)}>{position===practice.length-1?'Finish practice':'Next question'}</button>:
          <button className="prog-button" disabled={answer===null} onClick={()=>setChecked(true)}>Check answer</button>}</> :
        <><h3>Practice complete</h3><p>The entrance test uses your assigned questions and saves your answers after you sign in.</p><button className="prog-button" onClick={()=>move(0)}>Try again</button></>}
    </div></details>;
}
