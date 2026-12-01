# 生肖狂飆 / SnowRealm Games 整合（Alpha 0.6）
- 遊戲館：/games/zodiac-grand-prix/，使用既有 Games Neon Auth 會員 UI 與 /v1/profile。
- 玩家中心：新增遊戲目錄入口。收藏與最近遊玩保留本機行為。
- 遊戲引擎：獨立 Vercel 專案 https://zodiac-grand-prix.vercel.app/，iframe 固定來源、sandbox；postMessage 只傳經既有會員工作階段及 profile 確認的 signedIn boolean，非授權憑證。沒有傳 JWT、UUID、Email、錢包、權益或存檔。遊客可玩。
- 玩家中心的遊戲個人資料、權威成績、會員權益、雲端存檔尚未接上。不得以 boolean 或客戶端回傳對局發放金幣、授權付費資產或記入排位。正式跨站帳號綁定需註冊新 OAuth client、BFF/PKCE/nonce/state、伺服器驗證及撤銷機制，待正式 Identity gate 驗收。
- 共用美術：Asset Factory 的 release ZIP 匯入遊戲；schema snowrealm.asset-manifest/1、assetId SR-Z01..SR-Z12（可加名稱後綴）、SHA-256、7 個 Idle/Run/Drift/Skill/Eat/Hit/Celebrate clips；蛇另需 Seg00..Seg19。只在本機載入，非簽名的正式發行授權。R2 與 Neon 共用資產儲存尚未啟用。未匯入角色維持原型。
- 大型遊戲引擎不放入 Games PWA precache。封面、目錄與玩家中心更新 PWA shell 版本。
- 不修改任何現有會員 API、Identity issuer、金流、資料庫或 cube2。
- 需要實機驗收：登入與登出、玩家中心、直橫向觸控、WebGL iframe 啟動、匯入正式動畫角色與幀率。
