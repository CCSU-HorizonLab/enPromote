<template>
  <div class="avg-page" :class="{ 'ng-plus-theme': runMode === 'ng_plus' }">
    <div class="avg-shell">
      <!-- 1. 顶部精简导航条（与全站暖纸墨绿风格统一） -->
      <header class="avg-topbar">
        <div class="topbar-left">
          <button class="btn-back-pill" @click="goBackToModuleA" title="返回上一页">
            <span>←</span>
            <span>{{ entryFrom === 'adventure-hub' ? '剧情中枢' : (entryFrom === 'chapters' ? '闯关大厅' : '训练台') }}</span>
          </button>
          <div class="topbar-title-block">
            <h1>{{ scenarioData?.title || '正在加载剧本...' }}</h1>
            <span class="topbar-location" v-if="scenarioData?.sceneVisual?.sceneName">
              {{ scenarioData.sceneVisual.sceneName }}
            </span>
          </div>
        </div>

        <div class="topbar-center" v-if="scenarioData">
          <div class="mode-segmented">
            <button
              class="seg-option"
              :class="{ active: runMode === 'standard' }"
              @click="switchRunMode('standard')"
              :disabled="loading"
              title="一周目：大堂面谈（有台词与策略卡参考）"
            >
              👔 一周目·面谈
            </button>
            <button
              class="seg-option is-ng"
              :class="{ active: runMode === 'ng_plus' }"
              @click="switchRunMode('ng_plus')"
              :disabled="loading"
              title="二周目：午夜纯盲听（0 显露解锁黑金与免修特权）"
            >
              📞 二周目·盲听
            </button>
          </div>
        </div>

        <div class="topbar-right" v-if="scenarioData">
          <div class="progress-telemetry-pill" :class="getScoreClass(liveScore)" title="当前回合与好感度">
            <span class="ptp-round">第 {{ Math.min(3, currentRound + 1) }}/3 轮</span>
            <span class="ptp-divider">·</span>
            <span class="ptp-score">好感 <strong>{{ liveScore }}</strong><small>/100</small></span>
          </div>

          <button
            class="icon-pill-btn"
            :class="{ active: ttsEnabled }"
            @click="toggleTTS"
            :title="ttsEnabled ? '点击关闭语音朗读' : '点击开启语音朗读'"
          >
            {{ ttsEnabled ? '🔊' : '🔇' }}
          </button>

          <button class="icon-pill-btn" @click="showDossierModal = true" title="查看人物情报与档案">
            📁 情报
          </button>

          <button class="icon-pill-btn" @click="showRoleplayArchiveModal = true" title="查看角色扮演历史对局与回放">
            📜 往期战绩
          </button>

          <button class="icon-pill-btn" @click="resetSession" :disabled="loading" title="重开本局">
            🔄 重开
          </button>
        </div>
      </header>

      <!-- 轻量操作提示横幅 -->
      <div v-if="actionToast" class="avg-toast-banner">
        {{ actionToast }}
      </div>

      <main class="avg-workspace" v-if="scenarioData">
        <!-- 2. 情景对话剧场区（独立场景背景 + 扁平插画人物 + 舒展对白卡） -->
        <section class="story-stage-card" :class="{ 'is-night': runMode === 'ng_plus' }">
          <SceneBackdrop :scene-id="scenarioData.scenarioId" :run-mode="runMode" />

          <div class="stage-inner-grid">
            <div class="stage-character-col">
              <NpcAvatarStage
                :npc-id="scenarioData.npc?.npcId || 'arthur'"
                :emotion="currentEmotion"
                :speaking="Boolean(currentPlayingKey)"
                :thinking="loading"
                :npc-name="scenarioData.npc?.name || 'Arthur Pendelton'"
                :npc-title="scenarioData.npc?.title || 'Duty Manager'"
              />
            </div>

            <div class="stage-dialogue-col">
              <div
                class="dialogue-editorial-card"
                :class="{
                  'is-speaking': isPlayingVoice(latestNpcMessage.key),
                  'is-masked': isBubbleMasked(latestNpcMessage.key)
                }"
              >
                <div class="card-pointer" aria-hidden="true"></div>

                <div class="dlg-header">
                  <div class="dlg-speaker-meta">
                    <strong>{{ scenarioData.npc.name }}</strong>
                    <span class="dlg-role-tag">{{ scenarioData.npc.title }}</span>
                  </div>

                  <div class="dlg-actions">
                    <button
                      class="dlg-pill-btn"
                      :class="{ 'is-playing': isPlayingVoice(latestNpcMessage.key), 'is-loading': isLoadingVoice(latestNpcMessage.key) }"
                      @click="playSpeech(latestNpcMessage.content, latestNpcMessage.key, latestNpcMessage.audio)"
                      :title="isPlayingVoice(latestNpcMessage.key) ? '点击停止' : '重新播放此句英文发音'"
                    >
                      <span v-if="isLoadingVoice(latestNpcMessage.key)" class="spin-icon">⏳</span>
                      <span v-else-if="isPlayingVoice(latestNpcMessage.key)">🔊 朗读中</span>
                      <span v-else>🔊 朗读</span>
                    </button>

                    <button class="dlg-pill-btn" @click="showHistoryDrawer = true" title="查看本局完整对白">
                      💬 本局对白 ({{ messages.length }})
                    </button>
                  </div>
                </div>

                <!-- 当前心境微提示 -->
                <div class="dlg-status-whisper">
                  <span>{{ currentStatusPrompt }}</span>
                </div>

                <!-- 二周目盲听模式 vs 正常台词 -->
                <div v-if="isBubbleMasked(latestNpcMessage.key)" class="dlg-blind-panel">
                  <div class="blind-wave-row" @click="playSpeech(latestNpcMessage.content, latestNpcMessage.key, latestNpcMessage.audio)">
                    <span class="blind-phone-icon">{{ isPlayingVoice(latestNpcMessage.key) ? '🔊' : '🎧' }}</span>
                    <div class="blind-bars" :class="{ animating: isPlayingVoice(latestNpcMessage.key) }">
                      <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
                    </div>
                    <span class="blind-prompt-text">
                      {{ isPlayingVoice(latestNpcMessage.key) ? '来电播放中，请听清对方提出的突发变故...' : '点击收听午夜来电语音（文本已盲听遮罩）' }}
                    </span>
                  </div>

                  <div v-if="peekedClueKeys.includes(latestNpcMessage.key)" class="blind-clue-strip">
                    <span class="clue-label">💡 要点线索：</span>
                    <span v-for="chip in getClueChipsForBubble(latestNpcMessage.key, latestNpcMessage.content)" :key="chip" class="clue-chip">
                      {{ chip }}
                    </span>
                  </div>

                  <div class="blind-actions-row">
                    <button
                      v-if="!peekedClueKeys.includes(latestNpcMessage.key)"
                      class="btn-clue-soft"
                      @click.stop="peekClue(latestNpcMessage.key)"
                    >
                      💡 要点线索 ({{ cluePeekCount === 0 ? '保黑金-5分' : '再看破纯度' }})
                    </button>
                    <button class="btn-reveal-soft" @click.stop="revealSubtitle(latestNpcMessage.key)">
                      👁️ 查看完整台词 (破黑金)
                    </button>
                  </div>
                </div>

                <div v-else class="dlg-quote-body">
                  <p class="dlg-english-line">“{{ latestNpcMessage.content }}”</p>
                </div>

                <!-- 玩家上一句回应的柔和回声 -->
                <div v-if="latestUserMessage" class="dlg-user-echo">
                  <div class="echo-line">
                    <span class="echo-tag">你的上一句</span>
                    <span class="echo-content">“{{ latestUserMessage.content }}”</span>
                  </div>
                  <div v-if="latestUserMessage.evaluation" class="echo-eval-pills">
                    <span v-if="latestUserMessage.evaluation.dynamicTag || latestUserMessage.evaluation.stanceIdentified" class="eval-chip ok">
                      ⚡ {{ latestUserMessage.evaluation.dynamicTag || latestUserMessage.evaluation.stanceIdentified }}
                    </span>
                    <span v-if="typeof (latestUserMessage.evaluation.toneScore ?? latestUserMessage.evaluation.politenessScore) === 'number'" class="eval-chip tone">
                      🎩 礼貌 {{ latestUserMessage.evaluation.toneScore ?? latestUserMessage.evaluation.politenessScore }}/30
                    </span>
                    <span v-if="latestUserMessage.evaluation.pacingPenalty" class="eval-chip warn">
                      ⚠️ 操之过急 -{{ latestUserMessage.evaluation.pacingPenalty }}
                    </span>
                  </div>
                </div>

                <div v-if="loading" class="dlg-thinking-row">
                  <span class="thinking-dots"><i></i><i></i><i></i></span>
                  <span>{{ scenarioData.npc.name }} 正在思考你的回应...</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. 回复选项与自由开口工作区（自然排布于舞台下方，宽敞舒适不遮挡） -->
        <section class="response-deck-card" v-if="!isCompleted">
          <!-- 二周目待接听状态 -->
          <div v-if="runMode === 'ng_plus' && !ngCallStarted" class="ng-awaiting-box">
            <div class="ng-awaiting-copy">
              <span class="ng-ring-pill">📞 午夜内线响铃中</span>
              <h3>{{ scenarioData.npc.name }} 正在电话那头等待回应</h3>
              <p>二周目挑战会遮罩文字台词，请先点击右侧按钮接听并听清第 1 句来电。</p>
            </div>
            <button class="btn-ng-answer" @click="startNgPlusCall">
              🎧 接听并播放第 1 句
            </button>
          </div>

          <template v-else>
            <!-- 控制头：阶段提示 + 模式切换 -->
            <div class="deck-toolbar">
              <div class="deck-phase-info">
                <span class="phase-pill">{{ currentRoundMeta.phaseTitle }}</span>
                <span class="phase-guide">{{ currentRoundMeta.phaseHint }}</span>
              </div>

              <div class="reply-mode-switch">
                <button
                  class="reply-tab-btn"
                  :class="{ active: inputMode === 'cards' }"
                  @click="inputMode = 'cards'"
                >
                  🎴 策略话术选项
                </button>
                <button
                  class="reply-tab-btn"
                  :class="{ active: inputMode === 'speak' }"
                  @click="inputMode = 'speak'"
                >
                  🎙️ 自由开口 / 打字
                </button>
              </div>
            </div>

            <!-- 选项模式：3 张宽松易读的横向策略选项卡 -->
            <div v-if="inputMode === 'cards'" class="options-cards-grid">
              <button
                v-for="card in currentRoundCards"
                :key="card.id"
                type="button"
                class="option-tactic-card"
                :class="[`tone-${card.color}`, { 'is-busy': loading }]"
                :disabled="loading"
                @click="handlePlayCard(card)"
              >
                <div class="otc-top">
                  <span class="otc-badge" :class="`badge-${card.color}`">{{ card.tag }}</span>
                  <strong class="otc-title">{{ card.title }}</strong>
                </div>

                <p class="otc-english">“{{ card.english }}”</p>

                <div class="otc-bottom">
                  <span class="otc-effect">{{ card.effect }}</span>
                  <span class="otc-send-hint">选用此句 →</span>
                </div>
              </button>
            </div>

            <!-- 自由开口 / 键盘模式 -->
            <div v-else class="speak-composer-box">
              <div class="composer-hints-row">
                <span class="hints-label">💡 句式灵感（点击填入参考）：</span>
                <div class="hints-chips">
                  <button
                    v-for="card in currentRoundCards"
                    :key="card.id"
                    type="button"
                    class="hint-pill"
                    :class="`hint-${card.color}`"
                    @click="userInput = card.english"
                  >
                    {{ card.title }}
                  </button>
                </div>
              </div>

              <div class="composer-voice-bar">
                <div v-if="!isRecording" class="voice-idle-row">
                  <button
                    type="button"
                    class="btn-mic-primary"
                    @click="startVoiceRecording"
                    :disabled="loading"
                  >
                    <span>🎙️</span>
                    <span>点击开麦直接说英文</span>
                    <span class="mic-tag">Gemini 多模态直听</span>
                  </button>
                  <span class="mic-subtip">也可直接在下方输入框打字并按 Enter 发送</span>
                </div>

                <div v-else class="voice-active-row">
                  <div class="rec-live-status">
                    <span class="live-dot"></span>
                    <span>正在录制英文发音...</span>
                    <span class="rec-clock">{{ formatDuration(recordingDuration) }}</span>
                  </div>
                  <div class="rec-actions">
                    <button type="button" class="btn-rec-abort" @click="cancelVoiceRecording">放弃重录</button>
                    <button type="button" class="btn-rec-finish" @click="stopAndSendVoiceRecording">⏹️ 停止并发送</button>
                  </div>
                </div>
              </div>

              <div class="composer-input-row" v-if="!isRecording">
                <textarea
                  ref="textareaRef"
                  v-model="userInput"
                  placeholder="键入你的英文交涉对白（可点击上方句式灵感填入参考，或开麦直接说出）..."
                  rows="2"
                  @keydown.enter.prevent="sendMessage"
                  :disabled="loading"
                ></textarea>
                <button
                  type="button"
                  class="btn-submit-reply"
                  @click="sendMessage"
                  :disabled="!userInput.trim() || loading"
                >
                  发送回应 ↵
                </button>
              </div>
            </div>
          </template>
        </section>

        <!-- 结案后底部汇总条 -->
        <section v-else class="completed-summary-bar">
          <div class="csb-left">
            <span class="csb-icon">🏁</span>
            <div>
              <strong>本次酒店交涉已结案</strong>
              <p>可随时查看结案结算回执与金句复盘，或重新演练一次。</p>
            </div>
          </div>
          <div class="csb-actions">
            <button v-if="settlementData" class="btn-view-receipt" @click="showReceiptOverlay = true">
              🧾 查看结案账单
            </button>
            <button class="btn-view-receipt" @click="showRoleplayArchiveModal = true">
              📜 往期战绩
            </button>
            <button class="btn-restart-primary" @click="resetSession">🔄 重新演练本场景</button>
          </div>
        </section>
      </main>
    </div>

    <!-- 4. 浮动结算账单弹窗 -->
    <div v-if="isCompleted && settlementData && showReceiptOverlay" class="settlement-overlay" @click.self="showReceiptOverlay = false">
      <div
        class="receipt-stage-card"
        :class="[settlementData.outcome, 'prestige-' + (settlementData.prestigeTier || 'standard')]"
      >
        <button class="btn-close-receipt" @click="showReceiptOverlay = false" title="暂时收起账单以查看台词">✕</button>

        <div class="receipt-header">
          <div class="receipt-brand">
            <span class="hotel-emblem">{{ settlementData.prestigeTier === 'black_gold' ? '👑' : '🏰' }}</span>
            <div>
              <h4>THE ROYAL GARDEN HOTEL</h4>
              <small>{{ settlementData.runMode === 'ng_plus' ? 'NG+ MIDNIGHT BLIND-LISTENING RECEIPT' : 'LONDON · NIGHT AUDIT NEGOTIATION RECEIPT' }}</small>
            </div>
          </div>
          <div class="receipt-stars" :class="{ 'stars-black-gold': settlementData.prestigeTier === 'black_gold' }">
            <span v-for="s in 3" :key="s" class="star" :class="{ active: s <= settlementData.stars }">
              ★
            </span>
            <span class="stars-label">
              {{ settlementData.stars }} 星{{ settlementData.prestigeTier === 'black_gold' ? ' · 黑金认证' : '评级' }}
            </span>
          </div>
        </div>

        <div class="receipt-divider"></div>

        <!-- 正交第二维度：含金量材质印章 -->
        <div class="receipt-stamp" :class="'stamp-' + (settlementData.prestigeTier || 'standard')">
          <div class="stamp-title">{{ settlementData.prestigeLabel || '🥉 标准交涉通关' }}</div>
          <div class="stamp-reason" v-if="settlementData.prestigeReason">{{ settlementData.prestigeReason }}</div>
        </div>

        <!-- 黑金通关专属：模块 A 词库免修特权卡 -->
        <div class="receipt-privilege-card" v-if="settlementData.privilegeUnlocked?.unlocked">
          <div class="priv-badge">{{ settlementData.privilegeUnlocked.badge }}</div>
          <div class="priv-body">
            <strong>🎁 实战免修特权已激活 (Module A Linkage)</strong>
            <p>{{ settlementData.privilegeUnlocked.description }}</p>
            <span v-if="settlementData.persistedChapter?.privilegeExempted" class="priv-persisted-tag">
              ✅ 已永久写入账号档案：模块 A【酒店场景】全关免修直通已点亮
            </span>
          </div>
        </div>

        <!-- 二周目复盘 -->
        <div class="ng-twist-recap" v-if="runMode === 'ng_plus' && activeTwist">
          <span class="recap-tag">🔓 全场盲听台词已解锁复盘</span>
          <div><strong>本局突发变故：</strong>{{ activeTwist.title }}</div>
          <p>{{ activeTwist.phoneContextHint }}</p>
        </div>

        <div class="receipt-outcome">
          <h3>{{ settlementData.title }}</h3>
          <p class="story-desc">{{ settlementData.storyText }}</p>
        </div>

        <div class="receipt-quote">
          <div class="quote-header-row">
            <span class="quote-label">{{ scenarioData.npc.name }} 的结案表态：</span>
            <button
              class="btn-audio-speak btn-audio-mini"
              :class="{ 'is-playing': isPlayingVoice('receipt_final'), 'is-loading': isLoadingVoice('receipt_final') }"
              @click="playSpeech(settlementData.npcFinalReply, 'receipt_final')"
            >
              <span v-if="isLoadingVoice('receipt_final')" class="spin-icon">⏳</span>
              <span v-else-if="isPlayingVoice('receipt_final')">🔊 朗读中</span>
              <span v-else>🔊 听宣读</span>
            </button>
          </div>
          <p>“{{ settlementData.npcFinalReply }}”</p>
        </div>

        <!-- 客观得分明细 -->
        <div class="receipt-breakdown">
          <div class="breakdown-head-bar" @click="showBreakdownDetails = !showBreakdownDetails">
            <div class="bh-left">
              <span class="breakdown-title">📊 社交天平实战得分账本</span>
              <span class="breakdown-score-badge">{{ settlementData.finalScore }} / 100 分</span>
            </div>
            <button type="button" class="btn-toggle-breakdown">
              {{ showBreakdownDetails ? '收起明细 ▴' : '展开细目 ▾' }}
            </button>
          </div>

          <div v-if="showBreakdownDetails" class="breakdown-grid">
            <div class="b-row">
              <span>事实信息核验 (姓名/凭证)：</span>
              <strong>+{{ settlementData.scoreBreakdown.factClarityScore }} 分</strong>
            </div>
            <div class="b-row highlight-stance-row">
              <span>🛡️ 社交润滑招式 (委婉商量语气)：</span>
              <strong class="color-stance">+{{ settlementData.scoreBreakdown.pragmaticStanceScore ?? 15 }} 分</strong>
            </div>
            <div class="b-row highlight-chunk-row">
              <span>📦 场景业务零件 (酒店事实短语)：</span>
              <strong class="color-chunk">+{{ settlementData.scoreBreakdown.domainChunksScore ?? 15 }} 分</strong>
            </div>
            <div class="b-row">
              <span>英伦绅士礼仪 (得体度判定)：</span>
              <strong>+{{ settlementData.scoreBreakdown.toneScore }} 分</strong>
            </div>
            <div class="b-row penalty-row" v-if="settlementData.scoreBreakdown.roteMemorizationPenalty > 0">
              <span>📵 未回应二周目变故扣减：</span>
              <strong class="color-danger">-{{ settlementData.scoreBreakdown.roteMemorizationPenalty }} 分</strong>
            </div>
            <div class="b-row penalty-row" v-if="(settlementData.scoreBreakdown.cluePeekPenalty || 0) > 0">
              <span>💡 要点线索缓冲查看扣减：</span>
              <strong class="color-warning">-{{ settlementData.scoreBreakdown.cluePeekPenalty }} 分</strong>
            </div>
            <div class="b-row penalty-row" v-if="(settlementData.scoreBreakdown.deductions - (settlementData.scoreBreakdown.roteMemorizationPenalty || 0) - (settlementData.scoreBreakdown.cluePeekPenalty || 0)) > 0">
              <span>违规/操之过急扣减：</span>
              <strong class="color-danger">-{{ settlementData.scoreBreakdown.deductions - (settlementData.scoreBreakdown.roteMemorizationPenalty || 0) - (settlementData.scoreBreakdown.cluePeekPenalty || 0) }} 分</strong>
            </div>
            <div class="b-row cap-row" v-if="settlementData.scaffoldCapTriggered">
              <span>小抄使用封顶规则：</span>
              <strong class="color-warning">触发封顶 (得分压制至 75 分)</strong>
            </div>
          </div>
        </div>

        <div class="receipt-pedagogy-tip" v-if="settlementData.scaffoldCapTriggered">
          <div class="ptip-head">💡 认知科学复盘建议</div>
          <p>本局你使用了全句小抄顺利过关。但若想解锁 Arthur 的 <strong>3星【顶层行政套房】</strong>，下一局请尝试仅使用<strong>“装配语块”</strong>拼接短语，靠自己的语法粘合脱稿表达！</p>
        </div>

        <div class="receipt-takeaway" v-if="settlementData.oneKeyTakeaway">
          <div class="takeaway-head">
            <span class="takeaway-icon">🎯</span>
            <strong>本局破局金句 (One Key Takeaway)</strong>
            <button
              class="btn-audio-speak btn-audio-mini"
              :class="{ 'is-playing': isPlayingVoice('takeaway'), 'is-loading': isLoadingVoice('takeaway') }"
              @click="playSpeech(settlementData.oneKeyTakeaway.nativeSentence, 'takeaway')"
            >
              <span v-if="isLoadingVoice('takeaway')" class="spin-icon">⏳</span>
              <span v-else-if="isPlayingVoice('takeaway')">🔊 朗读中</span>
              <span v-else>🔊 地道发音</span>
            </button>
          </div>
          <p class="takeaway-sentence">“{{ settlementData.oneKeyTakeaway.nativeSentence }}”</p>
          <p class="takeaway-note">{{ settlementData.oneKeyTakeaway.usageNote }}</p>
          <button class="btn-deck-sync" @click="handleSyncDeck" :disabled="isSynced || isSyncingDeck">
            {{
              isSyncingDeck
                ? '⏳ 正在同步入库...'
                : (isSynced ? '✅ 已沉淀同步至模块 A 复习词库' : '🎙️ 将本局核心词同步入模块 A 复习池')
            }}
          </button>
          <div v-if="syncFeedback" class="sync-feedback-box" :class="{ guest: syncFeedback.requiresLogin }">
            <p>{{ syncFeedback.message }}</p>
            <div v-if="syncFeedback.words.length > 0" class="synced-word-chips">
              <span v-for="w in syncFeedback.words" :key="w" class="synced-chip">+ {{ w }}</span>
            </div>
          </div>
        </div>

        <div class="receipt-actions">
          <button class="btn-primary" @click="resetSession()">🔄 再练一次当前模式</button>
          <button
            v-if="runMode === 'standard'"
            class="btn-ng-challenge"
            @click="switchRunMode('ng_plus')"
          >
            📞 挑战二周目：午夜内线盲听 (赢黑金特权)
          </button>
          <button
            v-else
            class="btn-ghost"
            @click="switchRunMode('standard')"
          >
            👔 返回一周目·面谈模式
          </button>
          <button class="btn-ghost" @click="goBackToModuleA">
            {{ backTargetLabel }}
          </button>
        </div>
      </div>
    </div>

    <!-- 5. 历史交涉全流程记录抽屉 -->
    <div v-if="showHistoryDrawer" class="history-drawer-overlay" @click.self="showHistoryDrawer = false">
      <div class="history-drawer-card">
        <div class="hdc-header">
          <div class="hdc-title-group">
            <span>📜</span>
            <h3>交涉历史全景对白</h3>
            <small>共 {{ messages.length + 1 }} 条记录</small>
          </div>
          <button class="btn-close-hdc" @click="showHistoryDrawer = false">✕</button>
        </div>
        <div class="hdc-body">
          <div class="hdc-row hdc-npc">
            <div class="hdc-speaker-badge">👔 {{ scenarioData.npc.name }} (开场)</div>
            <p class="hdc-text">“{{ scenarioData.openingLine }}”</p>
          </div>
          <div
            v-for="(m, i) in messages"
            :key="i"
            class="hdc-row"
            :class="m.role === 'user' ? 'hdc-user' : 'hdc-npc'"
          >
            <div class="hdc-speaker-badge">
              {{ m.role === 'user' ? '👤 You (第 ' + (Math.floor(i / 2) + 1) + ' 回合)' : '👔 ' + scenarioData.npc.name }}
            </div>
            <p class="hdc-text">“{{ m.content }}”</p>
            <div v-if="m.evaluation" class="hdc-eval-strip">
              <span v-if="m.evaluation.dynamicTag || m.evaluation.stanceIdentified" class="eval-chip ok">
                ⚡ {{ m.evaluation.dynamicTag || m.evaluation.stanceIdentified }}
              </span>
              <span v-if="typeof (m.evaluation.toneScore ?? m.evaluation.politenessScore) === 'number'" class="eval-chip tone">
                🎩 礼貌 {{ m.evaluation.toneScore ?? m.evaluation.politenessScore }}/30
              </span>
              <span v-if="m.evaluation.pacingPenalty" class="eval-chip warn">
                ⚠️ 操之过急 -{{ m.evaluation.pacingPenalty }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 偷看整句示范与小抄警示弹窗 (Peek Modal) -->
    <div v-if="peekWeapon" class="peek-modal-overlay" @click.self="peekWeapon = null">
      <div class="peek-card">
        <div class="peek-header">
          <div class="peek-badge-row">
            <span class="peek-kicker">🔍 场外战术情报支援</span>
            <span class="peek-warning-tag">⚠️ 抄答案将锁定2星</span>
          </div>
          <h2>{{ peekWeapon.name || peekWeapon.phrase }}</h2>
          <button class="btn-close-peek" @click="peekWeapon = null">✕</button>
        </div>

        <div class="peek-body">
          <div class="peek-group">
            <span class="peek-lbl">🎯 战术沟通意图：</span>
            <p class="peek-txt">{{ peekWeapon.intent || peekWeapon.meaning }}</p>
          </div>

          <div class="peek-group">
            <span class="peek-lbl">🧩 核心承载语块 (建议重点记忆)：</span>
            <div class="chunk-highlight-box">
              <code>{{ peekWeapon.chunk || peekWeapon.phrase }}</code>
            </div>
          </div>

          <div class="peek-group">
            <span class="peek-lbl">📜 地道示范全句 (完整参考)：</span>
            <div class="full-sentence-box">
              “{{ peekWeapon.fullScaffold || peekWeapon.scaffold }}”
            </div>
          </div>

          <div class="peek-rule-box">
            <strong>⚠️ 规则与认知科学警示：</strong>
            <p>
              语言学习的本质在于<strong>“主动提取编码”</strong>。全句直接复制会产生虚假的掌握感。<br>
              • <strong>选择【记住了，自己打】</strong>：不触发任何惩罚，保持 <strong>3星顶层行政套房</strong> 冲击资格！<br>
              • <strong>选择【一键抄入】</strong>：将为你完整填入此句，但本局终局结算<strong>锁死在 2 星及格（标准大床房）</strong>。
            </p>
          </div>
        </div>

        <div class="peek-footer">
          <button class="btn-primary btn-remember" @click="handleRememberAndType">
            💪 我记住了，我自己打 (冲击 3 星)
          </button>
          <button class="btn-ghost btn-copy-cheat" @click="handleApplyFullScaffold">
            📋 实在想不出，一键抄入 (接受 2 星上限)
          </button>
        </div>
      </div>
    </div>

    <!-- 特工机密简报弹窗 (Mission Dossier Modal) -->
    <div v-if="showDossierModal && scenarioData" class="dossier-modal-overlay" @click.self="showDossierModal = false">
      <div class="dossier-card">
        <div class="dossier-header">
          <div class="dossier-header-top">
            <span class="kicker">📁 MISSION DOSSIER // 场景情报</span>
            <button class="btn-close-peek" @click="showDossierModal = false">✕</button>
          </div>
          <h2>{{ scenarioData.title }}</h2>
          <span class="location-tag">📍 {{ scenarioData.sceneVisual.sceneName }}</span>
        </div>
        <div class="dossier-body">
          <div class="dossier-section">
            <h4>🎯 核心任务目标</h4>
            <p>{{ scenarioData.objectiveDescription }}</p>
          </div>
          <div class="dossier-section">
            <h4>👤 交涉对象情报 ({{ scenarioData.npc.name }})</h4>
            <p><strong>当前心境：</strong>{{ scenarioData.dramaticContext.currentMentalState }}</p>
            <p class="highlight-p"><strong>破局要点：</strong>{{ scenarioData.dramaticContext.hiddenSoftSpot }}</p>
          </div>
          <div class="dossier-section">
            <h4>🎒 推荐核心表达</h4>
            <div class="dossier-weapons-list">
              <div v-for="w in scenarioData.inventoryWeapons" :key="w.phrase" class="dossier-wp-item">
                <code>{{ w.phrase }}</code>
                <span>{{ w.intent || w.meaning }}</span>
              </div>
            </div>
          </div>
        </div>
        <div class="dossier-footer">
          <button class="btn-primary" @click="showDossierModal = false">
            开始交涉对话 →
          </button>
        </div>
      </div>
    </div>

    <!-- 角色扮演往期历史与对白回放弹窗 -->
    <AvgRoleplayHistoryModal
      :visible="showRoleplayArchiveModal"
      :is-logged-in="Boolean(scenarioData?.isLoggedIn)"
      :chapter="activeChapter"
      @close="showRoleplayArchiveModal = false"
      @go-to-login="showRoleplayArchiveModal = false; router.push('/login')"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import NpcAvatarStage from '@/components/avg/NpcAvatarStage.vue';
import SceneBackdrop from '@/components/avg/SceneBackdrop.vue';
import AvgRoleplayHistoryModal from '@/components/avg/AvgRoleplayHistoryModal.vue';
import { getUserSettings, updateUserSettings } from '@/api/settings';

const route = useRoute();
const router = useRouter();

const activeChapter = computed(() => String(route.query.chapter || 'A').toUpperCase());
const entryFrom = computed(() => String(route.query.from || ''));
const backTargetLabel = computed(() => {
  if (entryFrom.value === 'adventure-hub') return '← 返回剧情中枢';
  if (entryFrom.value === 'chapters') return '← 返回闯关大厅';
  return '← 返回模块 A 训练台';
});

function goBackToModuleA() {
  if (entryFrom.value === 'adventure-hub') {
    router.push('/adventure-story');
  } else {
    router.push(entryFrom.value === 'chapters' ? '/chapters' : '/adventure');
  }
}

const showReceiptOverlay = ref(true);
const showRoleplayArchiveModal = ref(false);
const currentSessionKey = ref('');

const scenarioData = ref<any>(null);
const currentRound = ref(0);
const currentEmotion = ref('neutral');
const userInput = ref('');
const loading = ref(false);
const isResolving = ref(false);
const isCompleted = ref(false);
watch(isCompleted, (done) => {
  if (done) {
    showReceiptOverlay.value = true;
  }
});
const isSynced = ref(false);
const isSyncingDeck = ref(false);
const syncFeedback = ref<{ message: string; words: string[]; requiresLogin?: boolean } | null>(null);
const showDossierModal = ref(false);
const showContextDetails = ref(false);
const showBreakdownDetails = ref(false);
const chatViewportRef = ref<HTMLElement | null>(null);
const textareaRef = ref<HTMLTextAreaElement | null>(null);

const currentStatusPrompt = computed(() => {
  const npcName = scenarioData.value?.npc?.name || 'Arthur';
  if (currentEmotion.value === 'pleased') {
    return `${npcName} 神情舒展，对你的得体沟通颇有好感`;
  }
  if (currentEmotion.value === 'annoyed') {
    return `${npcName} 眉头微皱，感到被冒犯或按规程遇阻`;
  }
  if (currentEmotion.value === 'skeptical') {
    return `${npcName} 目光警惕，正在核对终端与查验证件`;
  }
  return `${npcName} 严苛审视，正按夜班规程与你核实`;
});

const showHistoryDrawer = ref(false);

const latestNpcMessage = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    if (messages.value[i].role === 'assistant') {
      return {
        key: `msg_${i}`,
        content: messages.value[i].content,
        audio: messages.value[i].audio
      };
    }
  }
  return {
    key: 'opening',
    content: scenarioData.value?.openingLine || '',
    audio: undefined
  };
});

const latestUserMessage = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    if (messages.value[i].role === 'user') {
      return messages.value[i];
    }
  }
  return null;
});

// 小抄与战术语块状态
const usedFullScaffold = ref(false);
const peekWeapon = ref<any>(null);
const actionToast = ref('');
let toastTimer: any = null;

function showToast(msg: string) {
  actionToast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    actionToast.value = '';
  }, 3800);
}

// 确定性天平与二周目盲听挑战状态
const runMode = ref<'standard' | 'ng_plus'>('standard');
const ngCallStarted = ref(false);
const activeTwist = ref<any>(null);
const revealedBubbles = ref<string[]>([]);
const subtitleRevealedCount = ref(0);
const cluePeekCount = ref(0);
const peekedClueKeys = ref<string[]>([]);
const twistAddressed = ref(true);
const liveScore = ref(15);
const factsVerified = ref<string[]>([]);
const weaponsHit = ref<string[]>([]);
const settlementData = ref<any>(null);

function startNgPlusCall() {
  ngCallStarted.value = true;
  if (!ttsEnabled.value) {
    ttsEnabled.value = true;
    localStorage.setItem('avg_tts_enabled', 'true');
  }
  if (scenarioData.value?.openingLine) {
    playSpeech(scenarioData.value.openingLine, 'opening');
  }
}

function isBubbleMasked(bubbleKey: string) {
  if (runMode.value !== 'ng_plus') return false;
  if (isCompleted.value) return false;
  return !revealedBubbles.value.includes(bubbleKey);
}

function getClueChipsForBubble(bubbleKey: string, content = ''): string[] {
  const chips: string[] = [];
  if (bubbleKey === 'opening' && activeTwist.value) {
    if (activeTwist.value.title) {
      chips.push(activeTwist.value.title.replace(/^突发变故：/, '📌 '));
    }
    const kws = Array.isArray(activeTwist.value.twistKeywords)
      ? activeTwist.value.twistKeywords.slice(0, 4)
      : [];
    if (kws.length > 0) {
      chips.push(`关键词: ${kws.join(' / ')}`);
    }
    return chips;
  }

  const numOrTimeMatches = String(content || '').match(/(?:£\d+|\$\d+|tomorrow|tonight|midnight|\d+\s+nights?|deposit|courtyard|surcharge|smoking|authorization|passport|confirmation)/gi) || [];
  const uniqueMatches = Array.from(new Set(numOrTimeMatches.map(m => m.trim()))).slice(0, 5);
  if (uniqueMatches.length > 0) {
    chips.push(`核心词: ${uniqueMatches.join(' · ')}`);
  } else {
    chips.push('留意对方核实条件与语气要求');
  }
  return chips;
}

async function peekClue(bubbleKey: string) {
  if (peekedClueKeys.value.includes(bubbleKey)) return;
  peekedClueKeys.value = [...peekedClueKeys.value, bubbleKey];
  cluePeekCount.value += 1;
  if (cluePeekCount.value <= 1) {
    showToast('💡 已解锁要点线索（-5分缓冲，未显露原文仍保留黑金冲刺资格！）');
  } else {
    showToast('💡 已查看第 2 次线索（累计查看超 1 次，本局将不再授予黑金纯度）');
  }
  try {
    const res = await fetch('/api/avg-test/peek-clue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'default', bubbleKey })
    });
    const json = await res.json();
    if (json?.success && typeof json?.data?.liveScore === 'number') {
      liveScore.value = json.data.liveScore;
    }
  } catch (err) {
    console.warn('记录查看要点线索失败:', err);
  }
}

async function revealSubtitle(bubbleKey: string) {
  if (revealedBubbles.value.includes(bubbleKey)) return;
  revealedBubbles.value = [...revealedBubbles.value, bubbleKey];
  subtitleRevealedCount.value += 1;
  showToast('👁️ 已显露英文台词（黑金纯度印记已失去，但仍可继续冲击 3 星！）');
  try {
    await fetch('/api/avg-test/reveal-subtitle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'default', bubbleKey })
    });
  } catch (err) {
    console.warn('记录显露台词失败:', err);
  }
}

const pacingInfo = ref({
  phase: 'phase1',
  label: 'Phase 1: 核实破冰期',
  hint: '⚠️ Arthur 正在查验身份。请先礼貌报出预订姓名与证件/订单号，切勿直接要求升房！'
});

const messages = ref<Array<{
  role: 'user' | 'assistant';
  content: string;
  isVoiceInput?: boolean;
  evaluation?: any;
  audio?: string;
}>>([]);

// --- Gemini 3.8 Flash-Lite TTS 语音朗读控制 ---
const ttsEnabled = ref<boolean>(localStorage.getItem('avg_tts_enabled') !== 'false');
const currentPlayingKey = ref<string | null>(null);
const loadingVoiceKey = ref<string | null>(null);
let currentAudio: HTMLAudioElement | null = null;
const audioCacheMap = new Map<string, string>();

function toggleTTS() {
  ttsEnabled.value = !ttsEnabled.value;
  localStorage.setItem('avg_tts_enabled', ttsEnabled.value ? 'true' : 'false');
  if (scenarioData.value?.isLoggedIn) {
    void updateUserSettings({ learningPreferences: { ttsEnabled: ttsEnabled.value } }).catch(() => {});
  }
  if (ttsEnabled.value) {
    showToast('🔊 已开启 NPC 语音自动朗读 (Gemini 3.8 Flash-Lite TTS)');
  } else {
    stopCurrentAudio();
    showToast('🔇 已关闭 NPC 语音自动朗读');
  }
}

function isPlayingVoice(key: string) {
  return currentPlayingKey.value === key;
}

function isLoadingVoice(key: string) {
  return loadingVoiceKey.value === key;
}

function stopCurrentAudio() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch (e) {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      // ignore
    }
  }
  currentPlayingKey.value = null;
}

async function playSpeech(text: string, key: string, preloadedAudio?: string) {
  if (!text) return;

  if (currentPlayingKey.value === key) {
    stopCurrentAudio();
    return;
  }

  stopCurrentAudio();

  let audioUrl = preloadedAudio || audioCacheMap.get(key) || audioCacheMap.get(text);

  if (!audioUrl) {
    loadingVoiceKey.value = key;
    try {
      const res = await fetch('/api/avg-test/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceName: scenarioData.value?.npc?.ttsVoice || 'Charon',
          npcId: scenarioData.value?.npc?.npcId || 'arthur'
        })
      });
      const json = await res.json();
      if (json.success && json.data?.audio) {
        audioUrl = json.data.audio;
        audioCacheMap.set(key, audioUrl);
        audioCacheMap.set(text, audioUrl);
      } else {
        speakWithBrowser(text, key);
        return;
      }
    } catch (e: any) {
      console.warn('TTS request fallback to browser:', e);
      speakWithBrowser(text, key);
      return;
    } finally {
      loadingVoiceKey.value = null;
    }
  }

  if (audioUrl) {
    try {
      const audio = new Audio(audioUrl);
      currentAudio = audio;
      currentPlayingKey.value = key;

      audio.onended = () => {
        if (currentPlayingKey.value === key) {
          currentPlayingKey.value = null;
          currentAudio = null;
        }
      };
      audio.onerror = () => {
        if (currentPlayingKey.value === key) {
          currentPlayingKey.value = null;
          currentAudio = null;
        }
      };

      await audio.play();
    } catch (err: any) {
      console.warn('Playback error, falling back to speech synthesis:', err);
      currentPlayingKey.value = null;
      speakWithBrowser(text, key);
    }
  }
}

// 浏览器 Web Speech API 原生发音兜底
function speakWithBrowser(text: string, key?: string) {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-GB';
      utterance.rate = 0.95;
      if (key) {
        currentPlayingKey.value = key;
        utterance.onend = () => {
          if (currentPlayingKey.value === key) {
            currentPlayingKey.value = null;
          }
        };
        utterance.onerror = () => {
          if (currentPlayingKey.value === key) {
            currentPlayingKey.value = null;
          }
        };
      }
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Browser speech synthesis error:', e);
      if (key && currentPlayingKey.value === key) {
        currentPlayingKey.value = null;
      }
    }
  }
}

// --- Gemini 原生多模态录音输入与直传 ---
const isRecording = ref(false);
const recordingDuration = ref(0);
let mediaRecorder: MediaRecorder | null = null;
let recordingMediaStream: MediaStream | null = null;
let audioChunks: Blob[] = [];
let recordingTimer: any = null;

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

async function startVoiceRecording() {
  if (loading.value || isCompleted.value) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    recordingMediaStream = stream;
    audioChunks = [];

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4');

    mediaRecorder = new MediaRecorder(stream, { mimeType });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        audioChunks.push(e.data);
      }
    };

    mediaRecorder.start(200);
    isRecording.value = true;
    recordingDuration.value = 0;

    clearInterval(recordingTimer);
    recordingTimer = setInterval(() => {
      recordingDuration.value++;
      if (recordingDuration.value >= 60) {
        stopAndSendVoiceRecording();
      }
    }, 1000);

    showToast('🎙️ 录音中... 请用英文清晰说出对白诉求');
  } catch (err: any) {
    console.error('麦克风权限开启失败:', err);
    showToast('⚠️ 无法获取麦克风，请在浏览器权限设置中允许麦克风访问');
  }
}

function cancelVoiceRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  if (recordingMediaStream) {
    recordingMediaStream.getTracks().forEach(t => t.stop());
    recordingMediaStream = null;
  }
  clearInterval(recordingTimer);
  isRecording.value = false;
  recordingDuration.value = 0;
  audioChunks = [];
  showToast('✕ 已取消录音');
}

async function stopAndSendVoiceRecording() {
  if (!mediaRecorder || mediaRecorder.state === 'inactive') return;

  clearInterval(recordingTimer);
  const recordedSec = recordingDuration.value;
  isRecording.value = false;

  mediaRecorder.onstop = async () => {
    if (recordingMediaStream) {
      recordingMediaStream.getTracks().forEach(t => t.stop());
      recordingMediaStream = null;
    }

    if (audioChunks.length === 0 || recordedSec < 1) {
      showToast('⚠️ 录音时间太短，请清晰说出完整对白');
      return;
    }

    const mimeType = mediaRecorder?.mimeType || 'audio/webm';
    const blob = new Blob(audioChunks, { type: mimeType });
    audioChunks = [];

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Audio = reader.result as string;
      await sendVoiceMessage(base64Audio, mimeType);
    };
    reader.readAsDataURL(blob);
  };

  mediaRecorder.stop();
}

async function sendVoiceMessage(audioBase64: string, mimeType: string) {
  if (loading.value || isCompleted.value) return;

  loading.value = true;
  showToast('⏳ Gemini 正在聆听并解析口语...');

  // 占位消息
  const tempMsgIndex = messages.value.length;
  messages.value.push({
    role: 'user',
    content: '🎙️ [正在解析录音...]',
    isVoiceInput: true
  });
  await scrollToBottom();

  try {
    const res = await fetch('/api/avg-test/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter: activeChapter.value,
        audioBase64,
        audioMimeType: mimeType,
        usedFullScaffold: usedFullScaffold.value,
        ttsEnabled: ttsEnabled.value
      })
    });
    const json = await res.json();

    if (json.success && json.data) {
      if (json.data.sessionKey) {
        currentSessionKey.value = json.data.sessionKey;
      }
      const userTranscript = json.data.transcription || 'Spoken English Input';
      messages.value[tempMsgIndex].content = userTranscript;
      messages.value[tempMsgIndex].evaluation = json.data.evaluation;

      currentRound.value = json.data.currentRound;
      liveScore.value = json.data.liveScore;
      currentEmotion.value = json.data.emotion;
      pacingInfo.value = json.data.pacing;
      usedFullScaffold.value = !!json.data.usedFullScaffold;
      twistAddressed.value = json.data.twistAddressed !== false;
      subtitleRevealedCount.value = json.data.subtitleRevealedCount ?? subtitleRevealedCount.value;
      factsVerified.value = json.data.factsVerified || [];
      weaponsHit.value = json.data.weaponsHit || [];

      // 添加 NPC 回复
      const assistantMsg = {
        role: 'assistant' as const,
        content: json.data.npcReply,
        audio: json.data.audio
      };
      messages.value.push(assistantMsg);

      // 若开启了 TTS，自动朗读
      const voiceMsgKey = 'msg_' + (messages.value.length - 1);
      if (ttsEnabled.value && json.data.audio) {
        playSpeech(json.data.npcReply, voiceMsgKey, json.data.audio);
      } else if (ttsEnabled.value) {
        speakWithBrowser(json.data.npcReply, voiceMsgKey);
      }

      // 自动结案落锁 (完成 3 回合)
      if (json.data.isCompleted && json.data.settlement) {
        settlementData.value = json.data.settlement;
        liveScore.value = json.data.settlement.finalScore;
        isCompleted.value = true;
        if (json.data.settlement.npcFinalEmotion) {
          currentEmotion.value = json.data.settlement.npcFinalEmotion;
        }
      }
    } else {
      messages.value.splice(tempMsgIndex, 1);
      showToast('⚠️ ' + (json.message || '录音未被成功识别'));
    }
  } catch (err: any) {
    console.error('语音交涉请求失败:', err);
    messages.value.splice(tempMsgIndex, 1);
    showToast('⚠️ 语音请求出错，请重试');
  } finally {
    loading.value = false;
    await scrollToBottom();
  }
}

onBeforeUnmount(() => {
  stopCurrentAudio();
  cancelVoiceRecording();
});

const npcIcon = computed(() => {
  if (scenarioData.value?.npc?.npcId === 'arthur') return '👔';
  return '👩‍🍳';
});

const emotionLabel = computed(() => {
  switch (currentEmotion.value) {
    case 'skeptical': return '挑眉审视 🤨';
    case 'annoyed': return '眉头微皱 💢';
    case 'pleased': return '优雅欠身 🎩';
    default: return '一丝不苟 👔';
  }
});

function getScoreClass(score: number) {
  if (score >= 85) return 'score-penthouse';
  if (score >= 65) return 'score-standard';
  return 'score-risk';
}

function getScoreTitle(score: number) {
  if (score >= 85) return '折服升房 (85~100)';
  if (score >= 65) return '标准达标 (65~84)';
  return '濒临拒单 (<65)';
}

async function scrollToBottom() {
  await nextTick();
  if (chatViewportRef.value) {
    chatViewportRef.value.scrollTop = chatViewportRef.value.scrollHeight;
  }
}

// 拆分通用社交招式 (How) 与 场景业务事实零件 (What)
const pragmaticStances = computed(() => {
  return (scenarioData.value?.inventoryWeapons || []).filter((w: any) => w.category === 'pragmatic_stance');
});

const domainChunks = computed(() => {
  return (scenarioData.value?.inventoryWeapons || []).filter((w: any) => w.category !== 'pragmatic_stance');
});

const stancesHitCount = computed(() => {
  const stancePhrases = new Set(pragmaticStances.value.map((w: any) => w.phrase.toLowerCase().trim()));
  return weaponsHit.value.filter((p: string) => stancePhrases.has(p.toLowerCase().trim())).length;
});

const domainChunksHitCount = computed(() => {
  const chunkPhrases = new Set(domainChunks.value.map((w: any) => w.phrase.toLowerCase().trim()));
  return weaponsHit.value.filter((p: string) => chunkPhrases.has(p.toLowerCase().trim())).length;
});

// 战术手牌模式 vs Speak 自由开火模式
const inputMode = ref<'cards' | 'speak'>('cards');

const currentRoundCards = computed(() => {
  const rounds = scenarioData.value?.tacticalRounds || [];
  const idx = Math.min(rounds.length - 1, Math.max(0, currentRound.value));
  return rounds[idx]?.cards || [];
});

const currentRoundMeta = computed(() => {
  const rounds = scenarioData.value?.tacticalRounds || [];
  const idx = Math.min(rounds.length - 1, Math.max(0, currentRound.value));
  return rounds[idx] || {
    phaseTitle: `第 ${Math.min(3, currentRound.value + 1)} 回合`,
    phaseHint: '观察 NPC 态度，打出你的战术卡牌'
  };
});

async function handlePlayCard(card: any) {
  if (loading.value || isCompleted.value) return;
  userInput.value = card.english;
  await sendMessage();
}

// 紧凑装配坞折叠、分类 Tab 与乐高智能磁吸状态
const isDeckCollapsed = ref(false);
const activeDeckTab = ref<'stances' | 'chunks' | 'all'>('stances');
const selectedStance = ref<any | null>(null);
const selectedChunk = ref<any | null>(null);
const isSmartSnapped = ref(false);

const displayedWeapons = computed(() => {
  if (activeDeckTab.value === 'stances') return pragmaticStances.value;
  if (activeDeckTab.value === 'chunks') return domainChunks.value;
  return scenarioData.value?.inventoryWeapons || [];
});

function clearSelection() {
  selectedStance.value = null;
  selectedChunk.value = null;
  isSmartSnapped.value = false;
  userInput.value = '';
  showToast('↺ 已重置装配台，输入框已清空');
}

// 乐高智能磁吸装配：点击招式与零件自动补齐语法胶水，消除机械剪辑疲劳，保留参数微调槽位
function handleInsertChunk(w: any) {
  if (isCompleted.value) return;

  const matrix = scenarioData.value?.smartSnapMatrix || {};

  if (w.category === 'pragmatic_stance') {
    // 点击社交招式卡
    if (selectedStance.value?.id === w.id) {
      // 再次点击取消当前招式
      selectedStance.value = null;
      if (selectedChunk.value) {
        userInput.value = selectedChunk.value.slotFormula || selectedChunk.value.chunk;
        isSmartSnapped.value = false;
      } else {
        userInput.value = '';
      }
      return;
    }

    selectedStance.value = w;

    // 若当前已有就绪的业务零件 -> 瞬间触发智能磁吸合体！
    if (selectedChunk.value && matrix[w.id]?.[selectedChunk.value.id]) {
      userInput.value = matrix[w.id][selectedChunk.value.id];
      isSmartSnapped.value = true;
      showToast(`⚡ 乐高磁吸成功：【${w.name}】+【${selectedChunk.value.name}】！语法胶水已自动补全，可微调括号内容直接发送！`);
    } else {
      userInput.value = w.slotFormula || w.chunk || w.phrase;
      isSmartSnapped.value = false;
      showToast(`🛡️ 社交招式【${w.name}】已就位！请点击右侧【📦 业务零件】完成智能合体！`);
    }
  } else {
    // 点击业务零件卡
    if (selectedChunk.value?.id === w.id) {
      // 再次点击取消当前零件
      selectedChunk.value = null;
      if (selectedStance.value) {
        userInput.value = selectedStance.value.slotFormula || selectedStance.value.chunk;
        isSmartSnapped.value = false;
      } else {
        userInput.value = '';
      }
      return;
    }

    selectedChunk.value = w;

    // 若当前已有就绪的社交招式 -> 瞬间触发智能磁吸合体！
    if (selectedStance.value && matrix[selectedStance.value.id]?.[w.id]) {
      userInput.value = matrix[selectedStance.value.id][w.id];
      isSmartSnapped.value = true;
      showToast(`⚡ 乐高磁吸成功：【${selectedStance.value.name}】+【${w.name}】！语法胶水已自动补全，可微调括号内容直接发送！`);
    } else {
      userInput.value = w.slotFormula || w.chunk || w.phrase;
      isSmartSnapped.value = false;
      showToast(`📦 业务零件【${w.name}】已就位！点击左侧【🛡️ 社交招式】可强化礼貌度与好感！`);
    }
  }

  // 战术策略预警：若在 Phase 1 选择了升房零件，给予即时策略预警（提示动脑，防无脑点）
  if (w.id === 'chunk_upgrade' && pacingInfo.value.phase === 'phase1') {
    showToast('⚠️ 策略警示：Arthur 正在查验身份（Phase 1），此时索要升房会被判定操之过急并扣分！建议先报出姓名与订单号。');
  }

  nextTick(() => {
    textareaRef.value?.focus();
  });
}

// 展开偷看整句示范弹窗
function handleOpenPeek(w: any) {
  peekWeapon.value = w;
}

// 选项A：记住了，自己打（保持3星资格）
function handleRememberAndType() {
  peekWeapon.value = null;
  showToast('💪 坚持自主脱稿输入！3星顶层行政套房冲击资格依然有效！');
  nextTick(() => {
    textareaRef.value?.focus();
  });
}

// 选项B：一键抄入（启用小抄保底，封顶2星）
function handleApplyFullScaffold() {
  if (!peekWeapon.value) return;
  const full = peekWeapon.value.fullScaffold || peekWeapon.value.scaffold;
  userInput.value = full;
  usedFullScaffold.value = true;
  peekWeapon.value = null;
  showToast('⚠️ 已启用全句小抄：本局终局结算上限锁死为 2 星及格！');
  nextTick(() => {
    textareaRef.value?.focus();
  });
}

// 将破局金句关键词与本局命中词块真实同步至模块 A UserWord 复习池
async function handleSyncDeck() {
  if (isSynced.value || isSyncingDeck.value) return;
  isSyncingDeck.value = true;
  try {
    const res = await fetch('/api/avg-test/sync-words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionKey: currentSessionKey.value,
        chapter: activeChapter.value,
        takeaway: settlementData.value?.oneKeyTakeaway?.nativeSentence || ''
      })
    });
    const json = await res.json();
    if (json.success && json.data) {
      if (json.data.requiresLogin) {
        syncFeedback.value = {
          requiresLogin: true,
          message: json.data.message || '当前为独立试玩状态，登录后可永久同步至模块 A 复习计划。',
          words: []
        };
        showToast('💡 当前为未登录试玩模式；登录模块 A 账号后可永久写入复习池！');
      } else {
        isSynced.value = true;
        const wordNames = (json.data.syncedWords || []).map((w: any) => w.word);
        syncFeedback.value = {
          requiresLogin: false,
          message: json.data.message || `已同步 ${wordNames.length} 个核心词到模块 A 复习池`,
          words: wordNames
        };
        showToast(`🎉 已沉淀 ${wordNames.length} 个酒店核心词到【模块 A · 第3关听力 & 复习计划】！`);
      }
    } else {
      showToast('⚠️ ' + (json.message || '同步词库失败'));
    }
  } catch (err) {
    console.error('同步模块 A 词汇失败:', err);
    showToast('⚠️ 网络错误，词汇同步失败');
  } finally {
    isSyncingDeck.value = false;
  }
}

// 初始化关卡数据
async function loadInitData(targetMode?: 'standard' | 'ng_plus') {
  loading.value = true;
  try {
    const query = new URLSearchParams();
    query.set('chapter', activeChapter.value);
    if (route.query.scenarioId) {
      query.set('scenarioId', String(route.query.scenarioId));
    }
    if (targetMode) {
      query.set('runMode', targetMode);
    }
    const res = await fetch(`/api/avg-test/init?${query.toString()}`);
    const json = await res.json();
    if (json.success && json.data) {
      scenarioData.value = json.data;
      currentSessionKey.value = json.data.sessionKey || '';
      runMode.value = json.data.runMode === 'ng_plus' ? 'ng_plus' : 'standard';
      activeTwist.value = json.data.activeTwist || null;
      twistAddressed.value = json.data.twistAddressed !== false;
      subtitleRevealedCount.value = json.data.subtitleRevealedCount || 0;
      revealedBubbles.value = json.data.revealedIndices || [];
      cluePeekCount.value = json.data.cluePeekCount || 0;
      peekedClueKeys.value = json.data.peekedClueKeys || [];
      currentRound.value = json.data.currentRound || 0;
      liveScore.value = json.data.liveScore || 15;
      pacingInfo.value = json.data.pacing;
      usedFullScaffold.value = !!json.data.usedFullScaffold;
      factsVerified.value = json.data.factsVerified || [];
      weaponsHit.value = json.data.weaponsHit || [];
      isCompleted.value = json.data.status === 'completed';
      settlementData.value = json.data.settlement || null;
      messages.value = Array.isArray(json.data.history) ? json.data.history : [];
      if (!isCompleted.value) {
        isSynced.value = false;
        syncFeedback.value = null;
        showBreakdownDetails.value = false;
        showHistoryDrawer.value = false;
      }
      const lastNpcTurn = [...messages.value].reverse().find(m => m.role === 'assistant') as any;
      currentEmotion.value = lastNpcTurn?.emotion || 'neutral';
      ngCallStarted.value = runMode.value !== 'ng_plus' || currentRound.value > 0 || messages.value.length > 0 || isCompleted.value;
      if (currentRound.value === 0) {
        inputMode.value = runMode.value === 'ng_plus' ? 'speak' : 'cards';
      }
      if (json.data.isLoggedIn) {
        getUserSettings()
          .then((res) => {
            const pref = res?.data?.data?.learningPreferences;
            if (pref && typeof pref.ttsEnabled === 'boolean') {
              ttsEnabled.value = pref.ttsEnabled;
              localStorage.setItem('avg_tts_enabled', pref.ttsEnabled ? 'true' : 'false');
            }
          })
          .catch(() => {});
      }
      await scrollToBottom();
    }
  } catch (err) {
    console.error('加载剧本失败:', err);
  } finally {
    loading.value = false;
  }
}

async function switchRunMode(targetMode: 'standard' | 'ng_plus') {
  if (loading.value) return;
  await resetSession(targetMode);
}

// 发送用户对白
async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || loading.value || isCompleted.value) return;

  userInput.value = '';
  selectedStance.value = null;
  selectedChunk.value = null;
  isSmartSnapped.value = false;
  messages.value.push({ role: 'user', content: text });
  loading.value = true;
  await scrollToBottom();

  try {
    const res = await fetch('/api/avg-test/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter: activeChapter.value,
        message: text,
        usedFullScaffold: usedFullScaffold.value,
        ttsEnabled: ttsEnabled.value,
        inputMode: inputMode.value
      })
    });
    const json = await res.json();

    if (json.success && json.data) {
      if (json.data.sessionKey) {
        currentSessionKey.value = json.data.sessionKey;
      }
      currentRound.value = json.data.currentRound;
      liveScore.value = json.data.liveScore;
      currentEmotion.value = json.data.emotion;
      pacingInfo.value = json.data.pacing;
      usedFullScaffold.value = !!json.data.usedFullScaffold;
      twistAddressed.value = json.data.twistAddressed !== false;
      subtitleRevealedCount.value = json.data.subtitleRevealedCount ?? subtitleRevealedCount.value;
      cluePeekCount.value = json.data.cluePeekCount ?? cluePeekCount.value;
      factsVerified.value = json.data.factsVerified || [];
      weaponsHit.value = json.data.weaponsHit || [];

      // 给上一条用户对白打上动态浮标标签
      const lastUserMsg = messages.value[messages.value.length - 1];
      if (lastUserMsg) {
        lastUserMsg.evaluation = json.data.evaluation;
      }

      // 添加 NPC 回应
      const assistantMsg = {
        role: 'assistant' as const,
        content: json.data.npcReply,
        audio: json.data.audio
      };
      messages.value.push(assistantMsg);

      // 自动播放 NPC 语音 (若开启 TTS 开关，配额耗尽时自动 fallback 浏览器发音)
      const voiceMsgKey = 'msg_' + (messages.value.length - 1);
      if (ttsEnabled.value && json.data.audio) {
        playSpeech(json.data.npcReply, voiceMsgKey, json.data.audio);
      } else if (ttsEnabled.value) {
        speakWithBrowser(json.data.npcReply, voiceMsgKey);
      }

      // 自动结案落锁 (完成 3 回合)
      if (json.data.isCompleted && json.data.settlement) {
        settlementData.value = json.data.settlement;
        liveScore.value = json.data.settlement.finalScore;
        isCompleted.value = true;
        if (json.data.settlement.npcFinalEmotion) {
          currentEmotion.value = json.data.settlement.npcFinalEmotion;
        }
      }
    } else if (json.isCompleted) {
      isCompleted.value = true;
    }
  } catch (err) {
    console.error('对白请求失败:', err);
  } finally {
    loading.value = false;
    await scrollToBottom();
  }
}

// 发起结案结算 (打印小票，彻底取消 D20 骰子)
async function resolveNegotiation() {
  if (isCompleted.value || isResolving.value) return;

  isResolving.value = true;
  loading.value = true;

  try {
    const res = await fetch('/api/avg-test/resolve-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter: activeChapter.value,
        finalStatement: messages.value.length ? messages.value[messages.value.length - 1].content : ''
      })
    });
    const json = await res.json();

    if (json.success && json.data) {
      if (json.data.sessionKey) {
        currentSessionKey.value = json.data.sessionKey;
      }
      settlementData.value = json.data.settlement;
      liveScore.value = json.data.settlement.finalScore;
      isCompleted.value = true;
      if (json.data.settlement.npcFinalEmotion) {
        currentEmotion.value = json.data.settlement.npcFinalEmotion;
      }
    }
  } catch (err) {
    console.error('结案结算失败:', err);
  } finally {
    isResolving.value = false;
    loading.value = false;
    await scrollToBottom();
  }
}

// 重置会话
async function resetSession(targetMode?: 'standard' | 'ng_plus') {
  stopCurrentAudio();
  loading.value = true;
  const nextMode = (typeof targetMode === 'string' ? targetMode : runMode.value) || 'standard';
  try {
    await fetch('/api/avg-test/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'default',
        runMode: nextMode,
        chapter: activeChapter.value,
        scenarioId: route.query.scenarioId ? String(route.query.scenarioId) : undefined
      })
    });
    if (route.query.runMode !== nextMode) {
      void router.replace({ query: { ...route.query, runMode: nextMode } }).catch(() => {});
    }
    currentSessionKey.value = '';
    userInput.value = '';
    selectedStance.value = null;
    selectedChunk.value = null;
    isSmartSnapped.value = false;
    messages.value = [];
    revealedBubbles.value = [];
    subtitleRevealedCount.value = 0;
    cluePeekCount.value = 0;
    peekedClueKeys.value = [];
    twistAddressed.value = nextMode !== 'ng_plus';
    activeTwist.value = null;
    ngCallStarted.value = nextMode !== 'ng_plus';
    currentEmotion.value = 'neutral';
    isCompleted.value = false;
    isSynced.value = false;
    syncFeedback.value = null;
    showBreakdownDetails.value = false;
    showHistoryDrawer.value = false;
    usedFullScaffold.value = false;
    peekWeapon.value = null;
    actionToast.value = '';
    settlementData.value = null;
    if (nextMode === 'ng_plus') {
      inputMode.value = 'speak';
    } else {
      inputMode.value = 'cards';
    }
    await loadInitData(nextMode);
    if (nextMode === 'ng_plus') {
      showToast('📞 已接入午夜内线盲听模式！点击【🎧 接听并播放第 1 句】开始挑战！');
    }
  } catch (err) {
    console.error('重置失败:', err);
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  const requestedMode = route.query.runMode === 'ng_plus'
    ? 'ng_plus'
    : (route.query.runMode === 'standard' ? 'standard' : undefined);
  await loadInitData(requestedMode);
  if (isCompleted.value) {
    await resetSession(requestedMode || runMode.value);
  }
});
</script>

<style scoped>
/* ========================================================
   WordWise 情景实战舞台 · 暖纸墨绿编辑美学（与主站风格统一）
   ======================================================== */
.avg-page {
  min-height: calc(100vh - 64px);
  background:
    radial-gradient(circle at 12% 8%, rgba(240, 164, 58, 0.14), transparent 34rem),
    radial-gradient(circle at 88% 18%, rgba(31, 138, 112, 0.1), transparent 32rem),
    #f7f4ea;
  color: #24312f;
  padding: 20px 0 48px;
  font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
  transition: background 0.35s ease, color 0.35s ease;
}

.avg-page.ng-plus-theme {
  background:
    radial-gradient(circle at top right, rgba(240, 164, 58, 0.18), transparent 36rem),
    radial-gradient(circle at bottom left, rgba(31, 138, 112, 0.14), transparent 32rem),
    #1b2432;
  color: #f8fafc;
}

.avg-shell {
  width: min(1140px, calc(100% - 32px));
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ================= 1. 顶部精简指令条 ================= */
.avg-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-radius: 20px;
  background: rgba(255, 253, 247, 0.94);
  border: 1px solid rgba(36, 49, 47, 0.1);
  box-shadow: 0 10px 26px rgba(50, 59, 52, 0.06);
}

.avg-page.ng-plus-theme .avg-topbar {
  background: rgba(27, 36, 50, 0.9);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.btn-back-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.14);
  color: #24312f;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.18s ease;
}

.btn-back-pill:hover {
  border-color: #1f8a70;
  color: #11614f;
  transform: translateY(-1px);
}

.avg-page.ng-plus-theme .btn-back-pill {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
  color: #f1f5f9;
}

.topbar-title-block {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}

.topbar-title-block h1 {
  margin: 0;
  font-size: 16px;
  font-weight: 900;
  color: inherit;
  white-space: nowrap;
}

.topbar-location {
  font-size: 12px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(31, 138, 112, 0.1);
  color: #11614f;
}

.avg-page.ng-plus-theme .topbar-location {
  background: rgba(240, 164, 58, 0.18);
  color: #fde68a;
}

/* 模式切换分段器 */
.mode-segmented {
  display: inline-flex;
  padding: 4px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.06);
  gap: 4px;
}

.avg-page.ng-plus-theme .mode-segmented {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.seg-option {
  border: none;
  background: transparent;
  color: #5b6965;
  font-size: 12.5px;
  font-weight: 700;
  padding: 6px 14px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.avg-page.ng-plus-theme .seg-option {
  color: #cbd5e1;
}

.seg-option.active {
  background: #ffffff;
  color: #11614f;
  box-shadow: 0 4px 12px rgba(36, 49, 47, 0.1);
}

.seg-option.is-ng.active {
  background: linear-gradient(135deg, #c27816 0%, #e09626 100%);
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(217, 119, 6, 0.35);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.progress-telemetry-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 700;
  border: 1px solid transparent;
}

.progress-telemetry-pill.score-penthouse {
  background: #dff3e8;
  color: #11614f;
  border-color: rgba(31, 138, 112, 0.28);
}

.progress-telemetry-pill.score-standard {
  background: #e3edf9;
  color: #25548d;
  border-color: rgba(66, 119, 184, 0.28);
}

.progress-telemetry-pill.score-risk {
  background: #fff1cf;
  color: #9a5b13;
  border-color: rgba(240, 164, 58, 0.36);
}

.ptp-divider {
  opacity: 0.45;
}

.icon-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.12);
  color: #24312f;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}

.icon-pill-btn:hover:not(:disabled) {
  border-color: #1f8a70;
  color: #11614f;
  transform: translateY(-1px);
}

.icon-pill-btn.active {
  background: #dff3e8;
  border-color: rgba(31, 138, 112, 0.35);
  color: #11614f;
}

.avg-page.ng-plus-theme .icon-pill-btn {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
  color: #f1f5f9;
}

.avg-toast-banner {
  padding: 10px 18px;
  border-radius: 14px;
  background: #e6f6ee;
  border: 1px solid rgba(31, 138, 112, 0.3);
  color: #11614f;
  font-size: 13.5px;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(31, 138, 112, 0.08);
  animation: fadeSlideDown 0.2s ease-out;
}

@keyframes fadeSlideDown {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ================= 2. 情景对话主舞台 ================= */
.avg-workspace {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.story-stage-card {
  position: relative;
  border-radius: 26px;
  overflow: hidden;
  border: 1px solid rgba(36, 49, 47, 0.11);
  box-shadow: 0 18px 42px rgba(50, 59, 52, 0.1);
  background: #f8f3e6;
}

.story-stage-card.is-night {
  border-color: rgba(240, 164, 58, 0.35);
  background: #18222f;
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.38);
}

.stage-inner-grid {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  align-items: end;
  gap: 28px;
  padding: 28px 34px 22px;
}

.stage-character-col {
  display: flex;
  justify-content: center;
  align-items: flex-end;
}

.stage-dialogue-col {
  align-self: center;
  min-width: 0;
}

/* 舒展纸感对白卡 */
.dialogue-editorial-card {
  position: relative;
  background: rgba(255, 255, 255, 0.96);
  border: 1.5px solid rgba(36, 49, 47, 0.1);
  border-radius: 22px;
  padding: 22px 26px;
  color: #24312f;
  box-shadow: 0 16px 36px rgba(36, 49, 47, 0.1);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.dialogue-editorial-card.is-speaking {
  border-color: #1f8a70;
  box-shadow: 0 16px 40px rgba(31, 138, 112, 0.18);
}

.dialogue-editorial-card.is-masked {
  border-color: #f0a43a;
}

.card-pointer {
  position: absolute;
  left: -10px;
  top: 44px;
  width: 18px;
  height: 18px;
  background: rgba(255, 255, 255, 0.96);
  border-left: 1.5px solid rgba(36, 49, 47, 0.1);
  border-bottom: 1.5px solid rgba(36, 49, 47, 0.1);
  transform: rotate(45deg);
}

.dialogue-editorial-card.is-speaking .card-pointer {
  border-left-color: #1f8a70;
  border-bottom-color: #1f8a70;
}

.dialogue-editorial-card.is-masked .card-pointer {
  border-left-color: #f0a43a;
  border-bottom-color: #f0a43a;
}

.dlg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.dlg-speaker-meta {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.dlg-speaker-meta strong {
  font-size: 17px;
  font-weight: 900;
  color: #1f2c29;
}

.dlg-role-tag {
  font-size: 12px;
  font-weight: 700;
  color: #1f8a70;
  background: #dff3e8;
  padding: 2px 10px;
  border-radius: 999px;
}

.dlg-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dlg-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 999px;
  background: #f7f4ea;
  border: 1px solid rgba(36, 49, 47, 0.12);
  color: #24312f;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}

.dlg-pill-btn:hover {
  border-color: #1f8a70;
  color: #11614f;
  background: #ffffff;
}

.dlg-pill-btn.is-playing {
  background: #dff3e8;
  border-color: #1f8a70;
  color: #11614f;
}

.dlg-pill-btn.is-loading {
  opacity: 0.7;
  cursor: wait;
}

.spin-icon {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  100% { transform: rotate(360deg); }
}

.dlg-status-whisper {
  font-size: 12.5px;
  font-weight: 600;
  color: #5b6965;
  background: #f8f4ea;
  padding: 6px 12px;
  border-radius: 10px;
  border-left: 3px solid #1f8a70;
  margin-bottom: 14px;
}

.dlg-quote-body {
  min-height: 54px;
}

.dlg-english-line {
  margin: 0;
  font-size: 18.5px;
  line-height: 1.62;
  font-weight: 500;
  color: #1f2c29;
  font-family: Georgia, "Times New Roman", "Microsoft YaHei", serif;
}

/* 二周目盲听面板 */
.dlg-blind-panel {
  background: #fff9eb;
  border: 1px solid rgba(240, 164, 58, 0.45);
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.blind-wave-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(240, 164, 58, 0.12);
  cursor: pointer;
  transition: background 0.18s ease;
}

.blind-wave-row:hover {
  background: rgba(240, 164, 58, 0.22);
}

.blind-phone-icon {
  font-size: 20px;
}

.blind-bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 18px;
}

.blind-bars span {
  width: 3px;
  height: 7px;
  background: #d97706;
  border-radius: 2px;
}

.blind-bars span:nth-child(2n) { height: 12px; }
.blind-bars span:nth-child(3n) { height: 16px; }

.blind-bars.animating span {
  animation: barWave 0.75s infinite ease-in-out alternate;
}
.blind-bars.animating span:nth-child(2) { animation-delay: 0.1s; }
.blind-bars.animating span:nth-child(3) { animation-delay: 0.2s; }
.blind-bars.animating span:nth-child(4) { animation-delay: 0.3s; }
.blind-bars.animating span:nth-child(5) { animation-delay: 0.15s; }
.blind-bars.animating span:nth-child(6) { animation-delay: 0.25s; }

@keyframes barWave {
  0% { transform: scaleY(0.45); }
  100% { transform: scaleY(1.35); }
}

.blind-prompt-text {
  font-size: 13px;
  font-weight: 700;
  color: #92400e;
}

.blind-clue-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px dashed rgba(217, 119, 6, 0.4);
}

.clue-label {
  font-size: 12px;
  font-weight: 800;
  color: #b45309;
}

.clue-chip {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
  background: #fff1cf;
  color: #92400e;
}

.blind-actions-row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-clue-soft,
.btn-reveal-soft {
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}

.btn-clue-soft {
  background: #fff1cf;
  border: 1px solid rgba(217, 119, 6, 0.4);
  color: #92400e;
}

.btn-clue-soft:hover {
  background: #fde68a;
}

.btn-reveal-soft {
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.15);
  color: #5b6965;
}

.btn-reveal-soft:hover {
  border-color: #24312f;
  color: #24312f;
}

/* 玩家上一句柔和回声 */
.dlg-user-echo {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed rgba(36, 49, 47, 0.12);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.echo-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.echo-tag {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.08);
  color: #5b6965;
}

.echo-content {
  font-size: 13.5px;
  color: #495753;
  font-style: italic;
}

.echo-eval-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.eval-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
}

.eval-chip.ok {
  background: #dff3e8;
  color: #11614f;
}

.eval-chip.tone {
  background: #e3edf9;
  color: #25548d;
}

.eval-chip.warn {
  background: #ffe2dc;
  color: #b4362a;
}

.dlg-thinking-row {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: #1f8a70;
}

.thinking-dots {
  display: inline-flex;
  gap: 4px;
}

.thinking-dots i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #1f8a70;
  animation: pulseDot 1.1s infinite ease-in-out;
}

.thinking-dots i:nth-child(2) { animation-delay: 0.18s; }
.thinking-dots i:nth-child(3) { animation-delay: 0.36s; }

@keyframes pulseDot {
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
  40% { transform: scale(1.1); opacity: 1; }
}

/* ================= 3. 回复选项与输入工作区（宽敞舒展，不再压迫） ================= */
.response-deck-card {
  background: rgba(255, 253, 247, 0.96);
  border: 1px solid rgba(36, 49, 47, 0.1);
  border-radius: 24px;
  padding: 22px 26px 26px;
  color: #24312f;
  box-shadow: 0 12px 32px rgba(50, 59, 52, 0.08);
}

.avg-page.ng-plus-theme .response-deck-card {
  background: #fffdf7;
  border-color: rgba(240, 164, 58, 0.35);
}

.ng-awaiting-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 6px 4px;
}

.ng-ring-pill {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: #fff1cf;
  color: #92400e;
  font-size: 12px;
  font-weight: 800;
  margin-bottom: 6px;
}

.ng-awaiting-copy h3 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: 800;
  color: #24312f;
}

.ng-awaiting-copy p {
  margin: 0;
  font-size: 13.5px;
  color: #5b6965;
}

.btn-ng-answer {
  padding: 12px 24px;
  border-radius: 999px;
  background: linear-gradient(135deg, #c27816 0%, #e09626 100%);
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 10px 24px rgba(217, 119, 6, 0.28);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.btn-ng-answer:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(217, 119, 6, 0.36);
}

.deck-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid rgba(36, 49, 47, 0.08);
}

.deck-phase-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.phase-pill {
  font-size: 12px;
  font-weight: 800;
  padding: 4px 12px;
  border-radius: 999px;
  background: #dff3e8;
  color: #11614f;
}

.phase-guide {
  font-size: 13.5px;
  font-weight: 600;
  color: #5b6965;
}

.reply-mode-switch {
  display: inline-flex;
  padding: 4px;
  border-radius: 999px;
  background: rgba(36, 49, 47, 0.06);
  gap: 4px;
}

.reply-tab-btn {
  border: none;
  background: transparent;
  color: #5b6965;
  font-size: 12.5px;
  font-weight: 700;
  padding: 6px 14px;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.reply-tab-btn.active {
  background: #ffffff;
  color: #11614f;
  box-shadow: 0 4px 10px rgba(36, 49, 47, 0.09);
}

/* 舒适的三栏回复选项卡片 */
.options-cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.option-tactic-card {
  width: 100%;
  text-align: left;
  background: #ffffff;
  border: 1.5px solid rgba(36, 49, 47, 0.11);
  border-radius: 18px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  color: #24312f;
  box-shadow: 0 6px 18px rgba(36, 49, 47, 0.04);
  transition: transform 0.18s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.option-tactic-card:hover:not(:disabled) {
  transform: translateY(-3px);
}

.option-tactic-card.tone-green:hover:not(:disabled) {
  border-color: #1f8a70;
  box-shadow: 0 14px 28px rgba(31, 138, 112, 0.15);
}

.option-tactic-card.tone-blue:hover:not(:disabled) {
  border-color: #4277b8;
  box-shadow: 0 14px 28px rgba(66, 119, 184, 0.15);
}

.option-tactic-card.tone-purple:hover:not(:disabled) {
  border-color: #8b5cf6;
  box-shadow: 0 14px 28px rgba(139, 92, 246, 0.15);
}

.option-tactic-card.is-busy,
.option-tactic-card:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.otc-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.otc-badge {
  font-size: 11px;
  font-weight: 800;
  padding: 3px 9px;
  border-radius: 999px;
  white-space: nowrap;
}

.badge-green {
  background: #dff3e8;
  color: #11614f;
}

.badge-blue {
  background: #e3edf9;
  color: #25548d;
}

.badge-purple {
  background: #f1e9ff;
  color: #6d28d9;
}

.otc-title {
  font-size: 14px;
  font-weight: 800;
  color: #1f2c29;
}

.otc-english {
  margin: 0;
  font-size: 14.8px;
  line-height: 1.58;
  color: #24312f;
  font-weight: 500;
  flex: 1;
}

.otc-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px dashed rgba(36, 49, 47, 0.1);
}

.otc-effect {
  font-size: 12px;
  font-weight: 600;
  color: #5b6965;
}

.otc-send-hint {
  font-size: 12px;
  font-weight: 800;
  color: #1f8a70;
  white-space: nowrap;
  transition: transform 0.18s ease;
}

.option-tactic-card.tone-blue .otc-send-hint {
  color: #4277b8;
}

.option-tactic-card.tone-purple .otc-send-hint {
  color: #7c3aed;
}

.option-tactic-card:hover .otc-send-hint {
  transform: translateX(3px);
}

/* Speak 自由开口 / 键盘模式 */
.speak-composer-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.composer-hints-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.hints-label {
  font-size: 12.5px;
  font-weight: 700;
  color: #5b6965;
}

.hints-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hint-pill {
  border: 1px solid rgba(36, 49, 47, 0.12);
  background: #ffffff;
  color: #24312f;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 11px;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.hint-pill:hover {
  border-color: #1f8a70;
  color: #11614f;
  background: #dff3e8;
}

.composer-voice-bar {
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.12);
  border-radius: 14px;
  padding: 10px 14px;
}

.voice-idle-row,
.voice-active-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.btn-mic-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 999px;
  background: #1f8a70;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(31, 138, 112, 0.22);
  transition: all 0.18s ease;
}

.btn-mic-primary:hover:not(:disabled) {
  background: #11614f;
  transform: translateY(-1px);
}

.mic-tag {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
}

.mic-subtip {
  font-size: 12.5px;
  color: #69736f;
}

.rec-live-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #c2410c;
}

.live-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #e9685b;
  animation: pulseLive 1s infinite;
}

@keyframes pulseLive {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(1.25); }
}

.rec-clock {
  font-family: monospace;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 6px;
  background: #ffe2dc;
  color: #991b1b;
}

.rec-actions {
  display: flex;
  gap: 8px;
}

.btn-rec-abort {
  padding: 7px 14px;
  border-radius: 999px;
  background: #f3f4f6;
  color: #4b5563;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-rec-finish {
  padding: 7px 16px;
  border-radius: 999px;
  background: #e9685b;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.composer-input-row {
  display: flex;
  gap: 12px;
  align-items: stretch;
}

.composer-input-row textarea {
  flex: 1;
  background: #ffffff;
  border: 1.5px solid rgba(36, 49, 47, 0.14);
  border-radius: 14px;
  padding: 10px 14px;
  font-size: 14.5px;
  line-height: 1.5;
  color: #24312f;
  resize: none;
  outline: none;
  transition: border-color 0.2s ease;
}

.composer-input-row textarea:focus {
  border-color: #1f8a70;
}

.btn-submit-reply {
  padding: 0 22px;
  border-radius: 14px;
  background: #1f8a70;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.18s ease;
}

.btn-submit-reply:hover:not(:disabled) {
  background: #11614f;
}

.btn-submit-reply:disabled {
  background: #cbd5e1;
  cursor: not-allowed;
}

/* 结案底部栏 */
.completed-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  background: rgba(255, 253, 247, 0.96);
  border: 1px solid rgba(31, 138, 112, 0.28);
  border-radius: 20px;
  padding: 16px 22px;
  color: #24312f;
}

.csb-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.csb-icon {
  font-size: 24px;
}

.csb-left strong {
  display: block;
  font-size: 15px;
  color: #11614f;
}

.csb-left p {
  margin: 2px 0 0;
  font-size: 13px;
  color: #5b6965;
}

.csb-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.btn-view-receipt,
.btn-restart-primary {
  padding: 9px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.18s ease;
}

.btn-view-receipt {
  background: #ffffff;
  border: 1px solid rgba(31, 138, 112, 0.35);
  color: #11614f;
}

.btn-restart-primary {
  background: #1f8a70;
  color: #ffffff;
}

/* ================= 4. 结算账单弹窗 ================= */
.settlement-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(24, 34, 32, 0.58);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 32px 16px;
  overflow-y: auto;
}

.receipt-stage-card {
  position: relative;
  max-width: 620px;
  width: 100%;
  margin: auto;
  background: #fffdf8;
  color: #24312f;
  border: 2px dashed rgba(31, 138, 112, 0.45);
  border-radius: 22px;
  padding: 28px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
}

.receipt-stage-card.prestige-black_gold {
  background: linear-gradient(145deg, #16181f 0%, #241d11 55%, #11151d 100%);
  color: #f8fafc;
  border: 2px solid #f0a43a;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55), 0 0 36px rgba(240, 164, 58, 0.22);
}

.btn-close-receipt {
  position: absolute;
  top: 14px;
  right: 16px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(36, 49, 47, 0.08);
  color: #5b6965;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

.prestige-black_gold .btn-close-receipt {
  background: rgba(255, 255, 255, 0.12);
  color: #e2e8f0;
}

.receipt-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding-right: 28px;
}

.receipt-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hotel-emblem {
  font-size: 26px;
}

.receipt-brand h4 {
  margin: 0;
  font-size: 15px;
  letter-spacing: 0.8px;
}

.receipt-brand small {
  font-size: 10.5px;
  color: #69736f;
}

.prestige-black_gold .receipt-brand small {
  color: #cbd5e1;
}

.receipt-stars {
  display: flex;
  align-items: center;
  gap: 3px;
}

.star {
  font-size: 20px;
  color: #d1d5db;
}

.star.active {
  color: #f0a43a;
}

.stars-black-gold .star.active {
  color: #fde047;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.8);
}

.stars-label {
  font-size: 12.5px;
  font-weight: 800;
  margin-left: 6px;
}

.receipt-divider {
  border-bottom: 1px dashed rgba(36, 49, 47, 0.15);
  margin: 16px 0;
}

.prestige-black_gold .receipt-divider {
  border-bottom-color: rgba(255, 255, 255, 0.15);
}

.receipt-stamp {
  padding: 10px 14px;
  border-radius: 12px;
  margin-bottom: 14px;
}

.stamp-title {
  font-size: 13.5px;
  font-weight: 800;
}

.stamp-reason {
  font-size: 12px;
  margin-top: 2px;
  opacity: 0.9;
}

.stamp-black_gold {
  background: rgba(240, 164, 58, 0.18);
  border: 1px solid rgba(251, 191, 36, 0.6);
  color: #fde68a;
}

.stamp-authentic {
  background: #dff3e8;
  border: 1px solid rgba(31, 138, 112, 0.35);
  color: #11614f;
}

.stamp-standard {
  background: #e3edf9;
  border: 1px solid rgba(66, 119, 184, 0.35);
  color: #25548d;
}

.stamp-assisted {
  background: #fff1cf;
  border: 1px solid rgba(240, 164, 58, 0.45);
  color: #92400e;
}

.receipt-privilege-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(240, 164, 58, 0.16);
  border: 1px solid rgba(251, 191, 36, 0.5);
  margin-bottom: 14px;
}

.priv-badge {
  background: #f0a43a;
  color: #1f2937;
  font-size: 11px;
  font-weight: 800;
  padding: 5px 10px;
  border-radius: 8px;
  white-space: nowrap;
}

.priv-body strong {
  display: block;
  font-size: 12.5px;
  margin-bottom: 2px;
}

.priv-body p {
  margin: 0;
  font-size: 12px;
  opacity: 0.9;
}

.priv-persisted-tag {
  display: inline-block;
  margin-top: 6px;
  padding: 3px 9px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.18);
  color: #34d399;
  font-size: 11.5px;
  font-weight: 700;
}

.ng-twist-recap {
  padding: 10px 14px;
  border-left: 3px solid #f0a43a;
  border-radius: 0 10px 10px 0;
  background: rgba(240, 164, 58, 0.1);
  margin-bottom: 14px;
  font-size: 12.5px;
}

.recap-tag {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: #d97706;
  margin-bottom: 4px;
}

.ng-twist-recap p {
  margin: 4px 0 0;
  opacity: 0.85;
}

.receipt-outcome h3 {
  margin: 0 0 6px;
  font-size: 19px;
  font-weight: 900;
  color: #11614f;
}

.prestige-black_gold .receipt-outcome h3 {
  color: #fde68a;
}

.story-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  opacity: 0.85;
}

.receipt-quote {
  background: rgba(31, 138, 112, 0.06);
  border-left: 3px solid #1f8a70;
  padding: 12px 14px;
  border-radius: 0 10px 10px 0;
  margin: 14px 0;
}

.prestige-black_gold .receipt-quote {
  background: rgba(255, 255, 255, 0.06);
  border-left-color: #f0a43a;
}

.quote-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.quote-label {
  font-size: 11.5px;
  font-weight: 700;
  opacity: 0.72;
}

.receipt-quote p {
  margin: 0;
  font-style: italic;
  font-size: 14px;
}

.btn-audio-speak {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(31, 138, 112, 0.1);
  border: 1px solid rgba(31, 138, 112, 0.3);
  color: #11614f;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.prestige-black_gold .btn-audio-speak {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
  color: #fde68a;
}

.receipt-breakdown {
  background: rgba(36, 49, 47, 0.04);
  border: 1px solid rgba(36, 49, 47, 0.1);
  border-radius: 12px;
  padding: 12px 14px;
  margin: 14px 0;
}

.prestige-black_gold .receipt-breakdown {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.12);
}

.breakdown-head-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
}

.bh-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.breakdown-title {
  font-size: 12.5px;
  font-weight: 800;
}

.breakdown-score-badge {
  background: #dff3e8;
  color: #11614f;
  font-size: 11.5px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
}

.btn-toggle-breakdown {
  background: transparent;
  border: 1px solid rgba(36, 49, 47, 0.18);
  color: inherit;
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 6px;
  cursor: pointer;
}

.breakdown-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(128, 128, 128, 0.25);
}

.b-row {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
}

.highlight-stance-row { color: #b45309; }
.prestige-black_gold .highlight-stance-row { color: #fde68a; }
.highlight-chunk-row { color: #25548d; }
.prestige-black_gold .highlight-chunk-row { color: #93c5fd; }
.color-danger { color: #dc2626; }
.color-warning { color: #d97706; }

.receipt-pedagogy-tip {
  background: #fff1cf;
  color: #92400e;
  border-left: 3px solid #f0a43a;
  padding: 10px 14px;
  border-radius: 0 10px 10px 0;
  margin-bottom: 14px;
  font-size: 12.5px;
}

.ptip-head {
  font-weight: 800;
  margin-bottom: 4px;
}

.receipt-pedagogy-tip p {
  margin: 0;
  line-height: 1.5;
}

.receipt-takeaway {
  background: rgba(31, 138, 112, 0.08);
  border: 1px solid rgba(31, 138, 112, 0.28);
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 16px;
}

.prestige-black_gold .receipt-takeaway {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(240, 164, 58, 0.35);
}

.takeaway-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  margin-bottom: 6px;
}

.takeaway-sentence {
  font-size: 15.5px;
  font-weight: 700;
  margin: 0 0 6px;
}

.takeaway-note {
  font-size: 12.5px;
  opacity: 0.85;
  margin: 0 0 10px;
}

.btn-deck-sync {
  background: #1f8a70;
  color: #ffffff;
  border-radius: 999px;
  padding: 7px 16px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-deck-sync:disabled {
  background: #10b981;
  cursor: default;
}

.sync-feedback-box {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #dff3e8;
  color: #11614f;
  font-size: 12.5px;
}

.sync-feedback-box.guest {
  background: #fff1cf;
  color: #92400e;
}

.sync-feedback-box p {
  margin: 0;
}

.synced-word-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.synced-chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: #ffffff;
  color: #11614f;
  font-size: 11.5px;
  font-weight: 700;
}

.receipt-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.btn-primary,
.btn-ng-challenge,
.btn-ghost {
  padding: 9px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.18s ease;
}

.btn-primary {
  background: #1f8a70;
  color: #ffffff;
}

.btn-ng-challenge {
  background: linear-gradient(135deg, #c27816 0%, #e09626 100%);
  color: #ffffff;
}

.btn-ghost {
  background: transparent;
  border: 1px solid rgba(36, 49, 47, 0.2);
  color: inherit;
}

.prestige-black_gold .btn-ghost {
  border-color: rgba(255, 255, 255, 0.25);
}

/* ================= 5. 抽屉与弹层 ================= */
.history-drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(24, 34, 32, 0.45);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: flex-end;
}

.history-drawer-card {
  width: 460px;
  max-width: 92vw;
  height: 100%;
  background: #fffdf7;
  color: #24312f;
  border-left: 1px solid rgba(36, 49, 47, 0.12);
  display: flex;
  flex-direction: column;
  box-shadow: -12px 0 36px rgba(0, 0, 0, 0.18);
  animation: slideDrawer 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes slideDrawer {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}

.hdc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(36, 49, 47, 0.1);
}

.hdc-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hdc-title-group h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.hdc-title-group small {
  font-size: 12px;
  color: #69736f;
}

.btn-close-hdc,
.btn-close-peek {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(36, 49, 47, 0.07);
  color: #5b6965;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
}

.hdc-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hdc-row {
  padding: 12px 15px;
  border-radius: 14px;
  width: 90%;
}

.hdc-npc {
  align-self: flex-start;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.1);
}

.hdc-user {
  align-self: flex-end;
  background: #dff3e8;
  border: 1px solid rgba(31, 138, 112, 0.22);
}

.hdc-speaker-badge {
  font-size: 11.5px;
  font-weight: 800;
  color: #11614f;
  margin-bottom: 4px;
}

.hdc-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
}

.hdc-eval-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

/* Peek & Dossier Modals */
.peek-modal-overlay,
.dossier-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(24, 34, 32, 0.52);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.peek-card,
.dossier-card {
  width: 100%;
  max-width: 560px;
  max-height: 88vh;
  overflow-y: auto;
  background: #fffdf7;
  color: #24312f;
  border: 1px solid rgba(36, 49, 47, 0.14);
  border-radius: 22px;
  padding: 24px 26px;
  box-shadow: 0 24px 54px rgba(0, 0, 0, 0.24);
}

.peek-header,
.dossier-header {
  position: relative;
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 1px solid rgba(36, 49, 47, 0.1);
}

.dossier-header-top,
.peek-badge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.peek-header .btn-close-peek {
  position: absolute;
  top: 0;
  right: 0;
}

.peek-kicker,
.kicker {
  font-size: 11.5px;
  font-weight: 800;
  color: #1f8a70;
  letter-spacing: 0.6px;
}

.peek-warning-tag {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: #fff1cf;
  color: #92400e;
}

.peek-header h2,
.dossier-header h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 900;
}

.location-tag {
  display: inline-block;
  margin-top: 4px;
  font-size: 12.5px;
  color: #5b6965;
}

.peek-body,
.dossier-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.peek-lbl,
.dossier-section h4 {
  display: block;
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 800;
  color: #11614f;
}

.peek-txt,
.dossier-section p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: #3f4e4b;
}

.highlight-p {
  margin-top: 6px !important;
  color: #9a5b13 !important;
}

.chunk-highlight-box,
.full-sentence-box {
  padding: 10px 14px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid rgba(36, 49, 47, 0.12);
}

.chunk-highlight-box code {
  color: #11614f;
  font-weight: 800;
}

.full-sentence-box {
  font-style: italic;
}

.peek-rule-box {
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff1cf;
  color: #92400e;
  font-size: 12px;
  line-height: 1.55;
}

.dossier-weapons-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 6px;
}

.dossier-wp-item {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 12.5px;
}

.dossier-wp-item code {
  padding: 2px 8px;
  border-radius: 6px;
  background: #dff3e8;
  color: #11614f;
  font-weight: 700;
  white-space: nowrap;
}

.peek-footer,
.dossier-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
  flex-wrap: wrap;
}

.btn-remember {
  flex: 1.2;
}

.btn-copy-cheat {
  flex: 1;
}

/* ================= 6. 响应式适配 ================= */
@media (max-width: 960px) {
  .stage-inner-grid {
    grid-template-columns: 230px minmax(0, 1fr);
    gap: 20px;
    padding: 22px 22px 18px;
  }

  .options-cards-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .avg-shell {
    width: calc(100% - 20px);
  }

  .stage-inner-grid {
    grid-template-columns: 1fr;
    gap: 14px;
    padding: 18px 16px;
  }

  .card-pointer {
    left: 50%;
    top: -10px;
    margin-left: -9px;
    border-left: 1.5px solid rgba(36, 49, 47, 0.1);
    border-top: 1.5px solid rgba(36, 49, 47, 0.1);
    border-bottom: none;
  }

  .dialogue-editorial-card.is-speaking .card-pointer {
    border-top-color: #1f8a70;
    border-left-color: #1f8a70;
    border-bottom-color: transparent;
  }

  .dialogue-editorial-card.is-masked .card-pointer {
    border-top-color: #f0a43a;
    border-left-color: #f0a43a;
    border-bottom-color: transparent;
  }

  .dialogue-editorial-card {
    padding: 18px;
  }

  .dlg-english-line {
    font-size: 16.5px;
  }

  .response-deck-card {
    padding: 18px 16px;
  }

  .composer-input-row {
    flex-direction: column;
  }

  .btn-submit-reply {
    min-height: 44px;
  }
}
</style>
