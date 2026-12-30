import { describe, expect, it } from 'vitest';

import { bitmapsIn, classOf, commandFor, figuresIn, highestWith, lineOf, processesIn, sampleOf, stateOf, verdict } from './memory.mjs';

const APP = 'com.ouspenski.buttometer.debug';

// What Android prints, in the shape its source gives it (ProcessList.dumpProcessOomList and
// ActivityThread.dumpMemInfoNativeAllocations), with other apps around ours.
const OOM = `ACTIVITY MANAGER OOM STATE (dumpsys activity oom)
  OOM levels:
    -900: SYSTEM_ADJ (   73,728K)
  Process OOM control (4 total, non-act at 1, non-svc at 1):
    PERS #  3: sys    F/ /PER  LCMNFUATI  t: 0 1711:system/1000 (fixed)
    Proc #  0: fg     T/A/TOP  LCMNFUATI  t: 0 21034:com.ouspenski.buttometer.debug/u0a412 (top-activity)
    Proc #  1: fg     F/ /BTOP ---N-----  t: 0 21102:com.google.android.webview:sandboxed_process0:org.chromium.content.app.SandboxedProcessService0:0/u0a187i14 (service)
        com.google.android.webview/org.chromium.content.app.SandboxedProcessService0:0<=Proc{21034:com.ouspenski.buttometer.debug/u0a412}
    Proc #  2: vis    F/ /BTOP ---N-----  t: 0 20990:com.google.android.webview:sandboxed_process0:org.chromium.content.app.SandboxedProcessService0:1/u0a187i13 (service)
        com.google.android.webview/org.chromium.content.app.SandboxedProcessService0:1<=Proc{20871:com.example.other/u0a300}
    Proc #  3: prcp   F/ /BFGS ---N-----  t: 0 2790:com.google.android.gms/u0a176 (service)
        com.google.android.gms/.location.persistent.LocationPersistentService<=Proc{21034:com.ouspenski.buttometer.debug/u0a412}
    Proc #  4: cch    b/ /CEM  ---------  t: 0 19020:com.ouspenski.buttometer/u0a398 (cch-empty)
`;
const FIGURES = `MemTotal:       11828532 kB
pid 21034
adj 0
RssAnon:\t  131072 kB
VmSwap:\t    2048 kB
pid 21102
adj 0
RssAnon:\t   92160 kB
VmSwap:\t       0 kB
`;
const MEMINFO = `Applications Memory Usage (in Kilobytes):
Uptime: 84215503 Realtime: 201153301

** MEMINFO in pid 21034 [com.ouspenski.buttometer.debug] **
                   Pss  Private  Private  SwapPss      Rss     Heap     Heap     Heap
                 Total    Dirty    Clean    Dirty    Total     Size    Alloc     Free
                ------   ------   ------   ------   ------   ------   ------   ------
  Native Heap    30216    30160        0       94    32500    47036    34671     8118
        TOTAL   142207    98764    20184      327   246320    56012    40312    11454

 App Summary
                       Pss(KB)                        Rss(KB)
                        ------                         ------
           TOTAL PSS:   142207            TOTAL RSS:   246320       TOTAL SWAP PSS:      327

 Native Allocations
                         Count                       Total(kB)
                        ------                         ------
     Other (malloced):      312                            191
  Other (nonmalloced):       24                             66
    Bitmap (malloced):        3                            512
 Bitmap (nonmalloced):        4                           1536
`;

describe('the app’s processes', () => {
  it('are its own and the web view’s that works for it, and no other app’s', () => {
    expect(processesIn(OOM, APP)).toEqual([{ pid: 21034, part: 'app' }, { pid: 21102, part: 'web view' }]);
  });
  it('are none when it isn’t running', () => {
    expect(processesIn(OOM.replaceAll('com.ouspenski.buttometer.debug', 'com.example.third'), APP)).toEqual([]);
  });
});

describe('a sample', () => {
  const sample = () => sampleOf(processesIn(OOM, APP), figuresIn(FIGURES), bitmapsIn(MEMINFO));
  it('is anonymous memory and swap of every process, with the bitmaps', () => {
    expect(sample()).toEqual({ state: 'foreground', memory: 220, swap: 2, parts: [{ part: 'app', memory: 130 }, { part: 'web view', memory: 90 }], bitmaps: 2 });
    expect(lineOf(sample())).toBe('in front: 220 MB (app 130 MB, web view 90 MB; 2.0 MB of it in swap), bitmaps 2.0 MB');
  });
  it('leaves out a process that ended between the two readings, and is none without the app’s own', () => {
    const late = figuresIn(FIGURES.replace(/pid 21102[\s\S]*/, 'pid 21102\nadj \n'));
    expect(sampleOf(processesIn(OOM, APP), late, 0)?.memory).toBe(130);
    expect(sampleOf(processesIn(OOM, APP), figuresIn('MemTotal: 11828532 kB\n'), 0)).toBeNull();
  });
  it('says so where Android prints no list of allocations, and has none where the list has no bitmap', () => {
    expect(bitmapsIn(MEMINFO.split(' Native Allocations')[0])).toBeNull();
    expect(bitmapsIn(MEMINFO.replace(/.*Bitmap.*\n/g, ''))).toBe(0);
  });
  it('is asked for in one command, which a process that ended meanwhile doesn’t fail', () => {
    expect(commandFor([1, 2])).toContain('for p in 1 2;');
    expect(commandFor([1, 2])).toMatch(/status 2>\/dev\/null; done; true$/);
  });
});

describe('against Play’s thresholds', () => {
  it('files a process as Play does', () => {
    expect([-800, 0, 199, 200, 249, 250, 699, 700, 799, 800, 899, 900, 999].map(stateOf)).toEqual(['foreground', 'foreground', 'foreground', 'service', 'service', 'background', 'background', 'cached', 'cached', 'background', 'background', 'cached', 'cached']);
  });
  it('counts a phone by the memory it tells, which is less than it is sold with', () => {
    expect([3199, 3200, 7500, 9216, 11551, 14336, 18432].map((mb) => classOf(mb).name)).toEqual(['under 4 GB', '4 GB', '8 GB', '12 GB', '12 GB', '16 GB', 'over 16 GB']);
  });
  const at = (state, memory, bitmaps) => ({ state, memory, bitmaps });
  it('keeps the highest of each state, and is under them', () => {
    const highest = [at('foreground', 300, 9), at('foreground', 200, 12), at('service', 180, null), at('service', 150, 0)].reduce(highestWith, {});
    expect(highest).toEqual({ foreground: { memory: 300, bitmaps: 12 }, service: { memory: 180, bitmaps: 0 } });
    const { lines, over } = verdict(highest, 11551);
    expect(over).toBe(false);
    expect(lines[1]).toBe('  in front: memory 300 MB of 3.25 GB; bitmaps 12 MB, no threshold');
    expect(lines[2]).toBe('  a service the person notices: memory 180 MB of 1.75 GB; bitmaps 0.0 MB of 200 MB');
  });
  it('says which one is over, memory or bitmaps', () => {
    expect(verdict(highestWith({}, at('service', 1800, 0)), 11551)).toMatchObject({ over: true, lines: [expect.anything(), expect.stringContaining('memory 1.76 GB of 1.75 GB, OVER'), expect.anything()] });
    expect(verdict(highestWith({}, at('cached', 100, 400)), 11551)).toMatchObject({ over: true, lines: [expect.anything(), expect.stringContaining('bitmaps 400 MB of 400 MB, OVER'), expect.anything()] });
  });
});
