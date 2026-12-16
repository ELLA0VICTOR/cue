import { Fragment } from "hono/jsx";
import { BRAND } from "../../config.ts";
import { clockTime, content, conversation } from "../content.ts";
import { Bubble } from "./Bubble.tsx";
import { MessageIcon } from "./Icons.tsx";

export function PhoneMock() {
  const { phone } = content;
  return (
    <div class="phone" role="img" aria-label={phone.label} data-phone data-initial-time={phone.initialTime} data-today={phone.today}
      data-placeholder={phone.placeholder} data-delivered={phone.delivered}>
      <div class="screen">
        <div class="island" />
        <div class="banner" data-banner>
          <div class="app"><MessageIcon size={18} /></div>
          <div style="flex:1"><div class="t"><b>{BRAND.name}</b><span>{phone.now}</span></div><p data-banner-text /></div>
        </div>
        <div class="sbar">
          <span data-status-clock>{clockTime(phone.finalTime).split(" ")[0]}</span>
          <span class="ic">{[5, 7, 9, 11].map((height) => <i key={height} style={`width:3px;height:${height}px`} />)}
            <i style="width:22px;height:11px;border-radius:3px;margin-left:4px;background:none;border:1.5px solid #000;position:relative" />
          </span>
        </div>
        <div class="head">
          <div class="av"><svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="11" fill="none" stroke="#fbf3e6" stroke-width="3" />
            <path d="M20 20v-6M20 20l-4.5 3" stroke="#fbf3e6" stroke-width="3" stroke-linecap="round" />
          </svg></div>
          <b>{BRAND.name} ›</b>
        </div>
        <div class="thread free" data-thread>
          {conversation.map((message, i) => (
            <Fragment key={String(i)}>
              {message.at !== undefined && <div class="stamp"><b>{phone.today}</b>{" "}{clockTime(message.at)}</div>}
              <Bubble {...message} playback />
            </Fragment>
          ))}
        </div>
        <div class="bar">
          <div class="plus">+</div>
          <div class="field" data-field>
            <span data-field-text>{phone.placeholder}</span><span class="send">
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
