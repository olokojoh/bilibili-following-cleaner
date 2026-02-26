(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const chance = (p) => Math.random() < p;
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

  const getCookie = (name) =>
    (document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)')) || [])[1] || '';

  const config = {
    excludeGroupNames: ['默认分组'], // 排除这些分组内的账号，不取关
    pageSize: 50,
    maxPages: 5,                   // 最多爬取页数（全部关注列表）
    maxUnfollow: 20,               // 最多取关多少个
    dryRun: true,                  // true 预演，false 真执行

    // 基础节奏
    crawlDelayMin: 450,
    crawlDelayMax: 1100,
    unfollowDelayMin: 1400,
    unfollowDelayMax: 3200,

    // 模拟人类行为
    enableHumanLike: true,
    batchPauseEvery: 6,            // 每处理 N 个取关后暂停一次
    batchPauseMin: 5000,
    batchPauseMax: 12000,

    longPauseProbability: 0.10,    // 10% 概率出现长暂停
    longPauseMin: 15000,
    longPauseMax: 35000,

    tinyScrollProbability: 0.65,   // 请求前后轻微滚动概率
    tinyScrollPxMin: 40,
    tinyScrollPxMax: 260,

    backoffOnFailMin: 2500,        // 失败退避
    backoffOnFailMax: 7000,

    verbose: true
  };

  const log = (...args) => config.verbose && console.log(...args);

  const humanDelay = async (min, max, label = '') => {
    const ms = rand(min, max);
    if (label) log(`${label} 等待 ${ms}ms`);
    await sleep(ms);
  };

  const tinyHumanScroll = async () => {
    if (!config.enableHumanLike) return;
    if (!chance(config.tinyScrollProbability)) return;
    try {
      const delta = rand(config.tinyScrollPxMin, config.tinyScrollPxMax) * (chance(0.5) ? 1 : -1);
      window.scrollBy({ top: delta, behavior: 'smooth' });
      await sleep(rand(180, 650));
    } catch (e) {}
  };

  const occasionalLongPause = async (reason = '') => {
    if (!config.enableHumanLike) return;
    if (!chance(config.longPauseProbability)) return;
    const ms = rand(config.longPauseMin, config.longPauseMax);
    log(`触发长暂停${reason ? `（${reason}）` : ''}: ${ms}ms`);
    await sleep(ms);
  };

  const maybeBatchPause = async (index) => {
    if (!config.enableHumanLike) return;
    if (index <= 0) return;
    if (index % config.batchPauseEvery !== 0) return;
    const ms = rand(config.batchPauseMin, config.batchPauseMax);
    log(`阶段暂停：已处理 ${index} 个，暂停 ${ms}ms`);
    await sleep(ms);
  };

  const csrf = decodeURIComponent(getCookie('bili_jct'));
  const vmid = (location.href.match(/space\.bilibili\.com\/(\d+)/) || [])[1];
  if (!csrf || !vmid) {
    console.log('请在自己的 B 站空间关注页执行');
    return;
  }

  const fetchJson = async (url, options = {}) => {
    await tinyHumanScroll();
    if (config.enableHumanLike) {
      await humanDelay(120, 480, '请求前停顿');
    }

    const r = await fetch(url, {
      credentials: 'include',
      cache: 'no-store',
      ...options
    });

    if (config.enableHumanLike) {
      await humanDelay(80, 260, '请求后停顿');
    }

    const j = await r.json();
    if (!r.ok || Number(j.code) !== 0) {
      throw new Error(`${url} -> code=${j.code}, msg=${j.message || j.msg || ''}`);
    }
    return j;
  };

  const parseList = (json) => {
    const d = json?.data || {};
    const list = Array.isArray(d.list) ? d.list
      : Array.isArray(d?.list?.list) ? d.list.list
      : Array.isArray(d.items) ? d.items
      : [];
    const total = Number(d.total ?? d.count ?? d?.list?.total ?? 0) || 0;

    return {
      total,
      items: list.map(it => ({
        uid: String(it?.mid ?? it?.uid ?? it?.fid ?? it?.member?.mid ?? '').trim(),
        uname: norm(it?.uname ?? it?.name ?? it?.member?.uname ?? it?.nickname ?? ''),
        tag: Array.isArray(it?.tag) ? it.tag.map(Number).filter(Number.isFinite) : []
      })).filter(x => x.uid)
    };
  };

  const parseTags = (json) => {
    const d = json?.data || {};
    const list = Array.isArray(d) ? d
      : Array.isArray(d.list) ? d.list
      : Array.isArray(d.tags) ? d.tags
      : Array.isArray(d.tag) ? d.tag
      : [];

    return list.map(t => ({
      tagid: Number(t?.tagid ?? t?.tag_id ?? t?.id),
      name: norm(t?.name ?? t?.tag_name ?? t?.title),
      count: Number(t?.count ?? t?.num ?? t?.total ?? 0) || 0
    })).filter(t => Number.isFinite(t.tagid));
  };

  const unfollowOne = async (uid) => {
    const body = new URLSearchParams({
      fid: String(uid),
      act: '2',
      re_src: '11',
      csrf,
      csrf_token: csrf
    });

    await tinyHumanScroll();
    if (config.enableHumanLike) {
      await humanDelay(180, 700, '取关前停顿');
    }

    const r = await fetch('https://api.bilibili.com/x/relation/modify', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: body.toString()
    });

    if (config.enableHumanLike) {
      await humanDelay(120, 420, '取关后停顿');
    }

    const j = await r.json();
    return { ok: r.ok, data: j };
  };

  try {
    console.log('步骤1：获取分组列表');
    const tagsJson = await fetchJson('https://api.bilibili.com/x/relation/tags');
    const tags = parseTags(tagsJson);
    console.table(tags);

    const excludeTagIds = tags
      .filter(t => config.excludeGroupNames.some(n => t.name === n || t.name.includes(n)))
      .map(t => t.tagid);

    console.log('排除分组名:', config.excludeGroupNames);
    console.log('排除 tagid:', excludeTagIds);

    console.log('步骤2：抓取全部关注列表（核心逻辑不变）');
    let pn = 1;
    let totalFromApi = 0;
    const all = [];
    const seen = new Set();

    while (pn <= config.maxPages) {
      const url = new URL('https://api.bilibili.com/x/relation/followings');
      url.searchParams.set('vmid', vmid);
      url.searchParams.set('pn', String(pn));
      url.searchParams.set('ps', String(config.pageSize));
      url.searchParams.set('order', 'desc');
      url.searchParams.set('order_type', 'attention');

      log(`抓取第 ${pn} 页...`);
      const json = await fetchJson(url.toString());
      const { total, items } = parseList(json);
      if (!totalFromApi) totalFromApi = total;

      console.log(`第 ${pn} 页: ${items.length} 条（累计去重前 ${all.length}）`);
      if (!items.length) break;

      for (const it of items) {
        if (!seen.has(it.uid)) {
          seen.add(it.uid);
          all.push(it);
        }
      }

      if (items.length < config.pageSize) break;
      if (totalFromApi && all.length >= totalFromApi) break;

      pn += 1;

      await humanDelay(config.crawlDelayMin, config.crawlDelayMax, '翻页间隔');
      await occasionalLongPause('分页抓取阶段');
    }

    console.log('全部抓取完成:', { totalFromApi, crawled: all.length });

    console.log('步骤3：排除指定分组（核心逻辑不变）');
    const filtered = all.filter(it => {
      const tagsOfUser = Array.isArray(it.tag) ? it.tag : [];
      return !tagsOfUser.some(tagid => excludeTagIds.includes(tagid));
    });

    console.log('排除后待处理数量:', filtered.length);
    console.table(filtered.slice(0, 20).map(x => ({ uid: x.uid, uname: x.uname, tag: x.tag })));

    if (config.dryRun) {
      console.log('预演模式，未执行取关。确认无误后把 dryRun 改成 false。');
      return;
    }

    console.log('步骤4：执行取关');
    const limit = Math.min(filtered.length, config.maxUnfollow);
    let success = 0;
    let failed = 0;

    for (let i = 0; i < limit; i++) {
      const u = filtered[i];

      await maybeBatchPause(i);
      await occasionalLongPause('取关阶段');

      try {
        console.log(`[${i + 1}/${limit}] 取关 ${u.uname} (${u.uid})`);
        const res = await unfollowOne(u.uid);

        if (res.ok && Number(res.data?.code) === 0) {
          success++;
          console.log(`成功: ${u.uname} (${u.uid})`);
        } else {
          failed++;
          console.log(`失败: ${u.uname} (${u.uid})`, res.data);

          const backoff = rand(config.backoffOnFailMin, config.backoffOnFailMax);
          log(`失败退避等待 ${backoff}ms`);
          await sleep(backoff);
        }
      } catch (e) {
        failed++;
        console.log(`异常: ${u.uname} (${u.uid})`, e);

        const backoff = rand(config.backoffOnFailMin, config.backoffOnFailMax);
        log(`异常退避等待 ${backoff}ms`);
        await sleep(backoff);
      }

      await humanDelay(config.unfollowDelayMin, config.unfollowDelayMax, '账号间隔');
    }

    console.log('完成', {
      success,
      failed,
      attempted: limit,
      crawled: all.length,
      filtered: filtered.length
    });

  } catch (e) {
    console.log('脚本执行失败:', e);
  }
})();
