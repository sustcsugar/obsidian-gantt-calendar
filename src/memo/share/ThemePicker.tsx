import { Button } from '../../ui/components/Controls';
import { themeIds, type ThemeId } from './types';
import { tr } from '../model';

/** 主题缩略图里展示的同一段短文，保证六套预览可以直接对比排版。 */
const themeSample=()=>tr('风过竹林，纸上还留着午后的光。','Light through bamboo, still on the paper.');

/** 各主题的纸张色与墨色，供选择器卡片本身着色，与渲染器色板一致。 */
export const themeSwatches:Record<ThemeId,{paper:string;ink:string;accent?:string;serif?:boolean}>={
  sticky:{paper:'#FFF4D2',ink:'#473728'},
  study:{paper:'#F5EFDE',ink:'#28251F',accent:'#A3382B',serif:true},
  graphite:{paper:'#DFDFDA',ink:'#303334'},
  editorial:{paper:'#F6EEDF',ink:'#2B2A33',accent:'#7CC4B0'},
  midnight:{paper:'#1C2029',ink:'#F1E9D9'},
  minimal:{paper:'#FCFBF8',ink:'#242421'},
};

export function themeLabels():Record<ThemeId,string>{
  return {
    sticky:tr('晨光便签','Morning sticky'),
    study:tr('松烟书斋','Pine soot study'),
    graphite:tr('铅灰手稿','Graphite draft'),
    editorial:tr('社交画报','Social poster'),
    midnight:tr('午夜独白','Midnight monologue'),
    minimal:tr('留白','Minimal'),
  };
}

/** 六套主题选择器。每张卡片用同一句样文展示该主题的纸张、墨色与字体倾向，当前主题有选中标记。 */
export function ThemePicker({value,onChange,disabled}:{value:ThemeId;onChange:(theme:ThemeId)=>void;disabled?:boolean}){
  const labels=themeLabels();
  return <div role="radiogroup" aria-label={tr('主题','Theme')} aria-disabled={disabled||undefined}
    data-memo-themes={themeIds.join(' ')}>
    {themeIds.map(id=>{
      const swatch=themeSwatches[id];
      const checked=id===value;
      return <Button key={id} role="radio" aria-checked={checked} aria-pressed={checked} data-memo-theme={id}
        data-gc-initial-focus={checked||undefined} disabled={disabled} tooltip={labels[id]}
        style={{'--theme-paper':swatch.paper,'--theme-ink':swatch.ink,'--theme-accent':swatch.accent??swatch.ink} as React.CSSProperties}
        onClick={()=>onChange(id)}>
        <span data-memo-theme-card={id} data-serif={swatch.serif||undefined} aria-hidden="true">
          <span data-memo-theme-sample>{themeSample()}</span>
        </span>
        <span data-memo-theme-label>{labels[id]}</span>
      </Button>;
    })}
  </div>;
}
