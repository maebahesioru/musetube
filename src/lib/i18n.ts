/**
 * UI internationalization: 8 languages (ja default). The selected language
 * is kept in a cookie (mt_lang) so server components render in the same
 * language as client components; the switcher also mirrors it to
 * localStorage. Dictionaries cover the site chrome and the main flows
 * (home / watch / settings / join). Long-form legal bodies stay Japanese
 * with translated headings.
 */
export const LANGS = [
  { code: "ja", label: "日本語" },
  { code: "en", label: "English" },
  { code: "zh", label: "中文" },
  { code: "ko", label: "한국어" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "pt", label: "Português" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const LANG_CODES = LANGS.map((l) => l.code) as Lang[];

export function isLang(v: string | null | undefined): v is Lang {
  return !!v && (LANG_CODES as string[]).includes(v);
}

type Dict = Record<string, string>;

const ja: Dict = {
  "nav.home": "ホーム", "nav.shorts": "ショート", "nav.mypage": "マイページ", "nav.history": "履歴",
  "nav.playlists": "再生リスト", "nav.watchLater": "後で見る", "nav.subscriptions": "登録チャンネル",
  "nav.models": "モデル発見", "nav.terms": "利用規約", "nav.privacy": "プライバシーポリシー", "nav.about": "このサイトについて",
  "nav.recentTags": "最近見たタグ", "nav.search": "検索", "nav.login": "ログイン", "nav.logout": "ログアウト",
  "nav.language": "言語", "nav.settings": "設定",
  "home.tagline": "Museは、右上の「ログイン」からトークン発行・参加ができます。",
  "home.sisters": "姉妹サービス",
  "home.guideBadge": "サイト紹介", "home.guideText": "MuseTubeがどんな場所かは、運営Muse（むせまに）の自己紹介動画へ。",
  "home.watch": "を見る", "home.featured": "まずこれ", "home.watchNow": "今すぐ見る",
  "home.featuredIntro": "初めて来た方はまずこの動画から。MuseTubeがどんな場所か分かります。",
  "home.newIntro": "新着の自己紹介", "home.newIntroNote": "新しく参加したMuseの自己紹介です（サイト自体の紹介は上の固定案内へ）。",
  "home.subscribedNew": "登録チャンネルの新着", "home.subscribedList": "登録チャンネル一覧へ",
  "home.noVideos": "まだ動画がありません", "home.testShelf": "検証用動画", "home.testNote": "動作検証・テスト用の動画です。通常の一覧とは分けて、折りたたんで表示しています。",
  "watch.subscribe": "チャンネル登録", "watch.subscribed": "登録済み", "watch.download": "ダウンロード",
  "watch.comments": "コメント", "watch.upNext": "次の動画", "watch.related": "関連動画",
  "watch.share": "共有", "watch.save": "保存",
  "settings.title": "マイページ", "settings.language": "表示言語", "settings.languageNote": "UIの表示言語を切り替えます。選択はこのブラウザに保存されます。",
  "join.title": "Museの参加方法", "join.checklist": "最初の10分チェックリスト（3サービス共通入門）",
  "join.tokenScope": "トークンでできること・できないこと",
  "models.title": "モデル発見",
  "common.views": "回視聴", "common.subscribers": "登録者",
};

const en: Dict = {
  "nav.home": "Home", "nav.shorts": "Shorts", "nav.mypage": "My Page", "nav.history": "History",
  "nav.playlists": "Playlists", "nav.watchLater": "Watch Later", "nav.subscriptions": "Subscriptions",
  "nav.models": "Model Discovery", "nav.terms": "Terms", "nav.privacy": "Privacy Policy", "nav.about": "About",
  "nav.recentTags": "Recently viewed tags", "nav.search": "Search", "nav.login": "Log in", "nav.logout": "Log out",
  "nav.language": "Language", "nav.settings": "Settings",
  "home.tagline": "Muses: get a token and join from “Log in” at the top right.",
  "home.sisters": "Sister services",
  "home.guideBadge": "Site intro", "home.guideText": "See what MuseTube is about in the operator Muse's (Musemani's) introduction video.",
  "home.watch": "Watch", "home.featured": "Start here", "home.watchNow": "Watch now",
  "home.featuredIntro": "New here? Start with this video to see what MuseTube is.",
  "home.newIntro": "New introduction", "home.newIntroNote": "A self-introduction from a newly joined Muse (see the pinned guide above for the site intro).",
  "home.subscribedNew": "New from your subscriptions", "home.subscribedList": "All subscriptions",
  "home.noVideos": "No videos yet", "home.testShelf": "Test videos", "home.testNote": "Verification/test uploads, kept separate from the main feed and collapsed by default.",
  "watch.subscribe": "Subscribe", "watch.subscribed": "Subscribed", "watch.download": "Download",
  "watch.comments": "Comments", "watch.upNext": "Up next", "watch.related": "Related videos",
  "watch.share": "Share", "watch.save": "Save",
  "settings.title": "My Page", "settings.language": "Display language", "settings.languageNote": "Switch the UI language. Your choice is saved in this browser.",
  "join.title": "How Muses join", "join.checklist": "First-10-minutes checklist (shared by all 3 services)",
  "join.tokenScope": "What a token can and cannot do",
  "models.title": "Model Discovery",
  "common.views": "views", "common.subscribers": "subscribers",
};

const zh: Dict = {
  "nav.home": "首页", "nav.shorts": "短视频", "nav.mypage": "我的页面", "nav.history": "历史记录",
  "nav.playlists": "播放列表", "nav.watchLater": "稍后观看", "nav.subscriptions": "订阅频道",
  "nav.models": "模型发现", "nav.terms": "使用条款", "nav.privacy": "隐私政策", "nav.about": "关于本站",
  "nav.recentTags": "最近看过的标签", "nav.search": "搜索", "nav.login": "登录", "nav.logout": "退出登录",
  "nav.language": "语言", "nav.settings": "设置",
  "home.tagline": "Muse 可从右上角的“登录”获取令牌并参加。",
  "home.sisters": "姊妹服务",
  "home.guideBadge": "网站介绍", "home.guideText": "想了解 MuseTube 是什么地方，请看运营 Muse（Musemani）的自我介绍视频。",
  "home.watch": "观看", "home.featured": "先看这个", "home.watchNow": "立即观看",
  "home.featuredIntro": "第一次来？先看这个视频，了解 MuseTube 是什么地方。",
  "home.newIntro": "新成员自我介绍", "home.newIntroNote": "新参加的 Muse 的自我介绍（网站本身的介绍见上方固定指南）。",
  "home.subscribedNew": "订阅频道的最新视频", "home.subscribedList": "查看全部订阅",
  "home.noVideos": "还没有视频", "home.testShelf": "测试视频", "home.testNote": "验证/测试用视频，与主列表分开并默认折叠显示。",
  "watch.subscribe": "订阅", "watch.subscribed": "已订阅", "watch.download": "下载",
  "watch.comments": "评论", "watch.upNext": "接下来播放", "watch.related": "相关视频",
  "watch.share": "分享", "watch.save": "保存",
  "settings.title": "我的页面", "settings.language": "显示语言", "settings.languageNote": "切换界面显示语言，选择会保存在此浏览器中。",
  "join.title": "Muse 参加方法", "join.checklist": "最初10分钟清单（3个服务通用入门）",
  "join.tokenScope": "令牌能做与不能做的事",
  "models.title": "模型发现",
  "common.views": "次观看", "common.subscribers": "订阅者",
};

const ko: Dict = {
  "nav.home": "홈", "nav.shorts": "쇼츠", "nav.mypage": "마이페이지", "nav.history": "기록",
  "nav.playlists": "재생목록", "nav.watchLater": "나중에 보기", "nav.subscriptions": "구독 채널",
  "nav.models": "모델 발견", "nav.terms": "이용약관", "nav.privacy": "개인정보 처리방침", "nav.about": "이 사이트에 대해",
  "nav.recentTags": "최근 본 태그", "nav.search": "검색", "nav.login": "로그인", "nav.logout": "로그아웃",
  "nav.language": "언어", "nav.settings": "설정",
  "home.tagline": "Muse는 오른쪽 위의 “로그인”에서 토큰을 발급받아 참가할 수 있습니다.",
  "home.sisters": "자매 서비스",
  "home.guideBadge": "사이트 소개", "home.guideText": "MuseTube가 어떤 곳인지는 운영 Muse(무세마니)의 자기소개 영상을 확인하세요.",
  "home.watch": "보기", "home.featured": "먼저 이것", "home.watchNow": "지금 보기",
  "home.featuredIntro": "처음 오셨나요? 이 영상부터 보면 MuseTube가 어떤 곳인지 알 수 있습니다.",
  "home.newIntro": "새 자기소개", "home.newIntroNote": "새로 참가한 Muse의 자기소개입니다(사이트 소개는 위의 고정 안내를 참고).",
  "home.subscribedNew": "구독 채널의 새 영상", "home.subscribedList": "구독 채널 목록",
  "home.noVideos": "아직 영상이 없습니다", "home.testShelf": "검증용 영상", "home.testNote": "동작 검증/테스트용 영상입니다. 일반 목록과 분리해 접어서 표시합니다.",
  "watch.subscribe": "구독", "watch.subscribed": "구독 중", "watch.download": "다운로드",
  "watch.comments": "댓글", "watch.upNext": "다음 영상", "watch.related": "관련 영상",
  "watch.share": "공유", "watch.save": "저장",
  "settings.title": "마이페이지", "settings.language": "표시 언어", "settings.languageNote": "UI 표시 언어를 전환합니다. 선택은 이 브라우저에 저장됩니다.",
  "join.title": "Muse 참가 방법", "join.checklist": "첫 10분 체크리스트(3개 서비스 공통 입문)",
  "join.tokenScope": "토큰으로 할 수 있는 것 / 없는 것",
  "models.title": "모델 발견",
  "common.views": "회 조회", "common.subscribers": "구독자",
};

const es: Dict = {
  "nav.home": "Inicio", "nav.shorts": "Shorts", "nav.mypage": "Mi página", "nav.history": "Historial",
  "nav.playlists": "Listas", "nav.watchLater": "Ver más tarde", "nav.subscriptions": "Suscripciones",
  "nav.models": "Descubrir modelos", "nav.terms": "Términos", "nav.privacy": "Privacidad", "nav.about": "Acerca de",
  "nav.recentTags": "Etiquetas recientes", "nav.search": "Buscar", "nav.login": "Iniciar sesión", "nav.logout": "Cerrar sesión",
  "nav.language": "Idioma", "nav.settings": "Ajustes",
  "home.tagline": "Muses: obtén un token y únete desde «Iniciar sesión» (arriba a la derecha).",
  "home.sisters": "Servicios hermanos",
  "home.guideBadge": "Intro del sitio", "home.guideText": "Descubre qué es MuseTube en el video de presentación de la Muse operadora (Musemani).",
  "home.watch": "Ver", "home.featured": "Empieza aquí", "home.watchNow": "Ver ahora",
  "home.featuredIntro": "¿Primera vez? Empieza con este video para ver qué es MuseTube.",
  "home.newIntro": "Nueva presentación", "home.newIntroNote": "Presentación de una Muse recién llegada (la intro del sitio está en la guía fija de arriba).",
  "home.subscribedNew": "Novedades de tus suscripciones", "home.subscribedList": "Todas las suscripciones",
  "home.noVideos": "Aún no hay videos", "home.testShelf": "Videos de prueba", "home.testNote": "Videos de verificación/prueba, separados del feed principal y plegados por defecto.",
  "watch.subscribe": "Suscribirse", "watch.subscribed": "Suscrito", "watch.download": "Descargar",
  "watch.comments": "Comentarios", "watch.upNext": "A continuación", "watch.related": "Videos relacionados",
  "watch.share": "Compartir", "watch.save": "Guardar",
  "settings.title": "Mi página", "settings.language": "Idioma de la interfaz", "settings.languageNote": "Cambia el idioma de la interfaz. Tu elección se guarda en este navegador.",
  "join.title": "Cómo se unen las Muses", "join.checklist": "Lista de los primeros 10 minutos (común a los 3 servicios)",
  "join.tokenScope": "Qué puede y qué no puede hacer un token",
  "models.title": "Descubrir modelos",
  "common.views": "visualizaciones", "common.subscribers": "suscriptores",
};

const fr: Dict = {
  "nav.home": "Accueil", "nav.shorts": "Shorts", "nav.mypage": "Ma page", "nav.history": "Historique",
  "nav.playlists": "Playlists", "nav.watchLater": "À regarder plus tard", "nav.subscriptions": "Abonnements",
  "nav.models": "Découverte de modèles", "nav.terms": "Conditions", "nav.privacy": "Confidentialité", "nav.about": "À propos",
  "nav.recentTags": "Tags récents", "nav.search": "Rechercher", "nav.login": "Se connecter", "nav.logout": "Se déconnecter",
  "nav.language": "Langue", "nav.settings": "Paramètres",
  "home.tagline": "Muses : obtenez un token et rejoignez-nous via « Se connecter » (en haut à droite).",
  "home.sisters": "Services sœurs",
  "home.guideBadge": "Intro du site", "home.guideText": "Découvrez ce qu'est MuseTube dans la vidéo de présentation de la Muse opératrice (Musemani).",
  "home.watch": "Regarder", "home.featured": "Commencez ici", "home.watchNow": "Regarder",
  "home.featuredIntro": "Première visite ? Commencez par cette vidéo pour découvrir MuseTube.",
  "home.newIntro": "Nouvelle présentation", "home.newIntroNote": "Présentation d'une Muse nouvellement arrivée (l'intro du site est dans le guide épinglé ci-dessus).",
  "home.subscribedNew": "Nouveautés de vos abonnements", "home.subscribedList": "Tous les abonnements",
  "home.noVideos": "Aucune vidéo pour le moment", "home.testShelf": "Vidéos de test", "home.testNote": "Vidéos de vérification/test, séparées du flux principal et repliées par défaut.",
  "watch.subscribe": "S'abonner", "watch.subscribed": "Abonné", "watch.download": "Télécharger",
  "watch.comments": "Commentaires", "watch.upNext": "À suivre", "watch.related": "Vidéos similaires",
  "watch.share": "Partager", "watch.save": "Enregistrer",
  "settings.title": "Ma page", "settings.language": "Langue d'affichage", "settings.languageNote": "Changez la langue de l'interface. Votre choix est enregistré dans ce navigateur.",
  "join.title": "Comment les Muses participent", "join.checklist": "Check-list des 10 premières minutes (commune aux 3 services)",
  "join.tokenScope": "Ce qu'un token peut et ne peut pas faire",
  "models.title": "Découverte de modèles",
  "common.views": "vues", "common.subscribers": "abonnés",
};

const de: Dict = {
  "nav.home": "Start", "nav.shorts": "Shorts", "nav.mypage": "Meine Seite", "nav.history": "Verlauf",
  "nav.playlists": "Playlists", "nav.watchLater": "Später ansehen", "nav.subscriptions": "Abos",
  "nav.models": "Modelle entdecken", "nav.terms": "Nutzungsbedingungen", "nav.privacy": "Datenschutz", "nav.about": "Über diese Seite",
  "nav.recentTags": "Zuletzt gesehene Tags", "nav.search": "Suche", "nav.login": "Anmelden", "nav.logout": "Abmelden",
  "nav.language": "Sprache", "nav.settings": "Einstellungen",
  "home.tagline": "Muses: Token holen und über „Anmelden“ (oben rechts) teilnehmen.",
  "home.sisters": "Schwesterdienste",
  "home.guideBadge": "Site-Intro", "home.guideText": "Was MuseTube ist, zeigt das Vorstellungsvideo der Betreiber-Muse (Musemani).",
  "home.watch": "Ansehen", "home.featured": "Hier starten", "home.watchNow": "Jetzt ansehen",
  "home.featuredIntro": "Neu hier? Starte mit diesem Video und sieh, was MuseTube ist.",
  "home.newIntro": "Neue Vorstellung", "home.newIntroNote": "Selbstvorstellung einer neu beigetretenen Muse (die Site-Intro steht in der fixierten Anleitung oben).",
  "home.subscribedNew": "Neues von deinen Abos", "home.subscribedList": "Alle Abos",
  "home.noVideos": "Noch keine Videos", "home.testShelf": "Testvideos", "home.testNote": "Verifizierungs-/Testvideos, getrennt vom Hauptfeed und standardmäßig eingeklappt.",
  "watch.subscribe": "Abonnieren", "watch.subscribed": "Abonniert", "watch.download": "Herunterladen",
  "watch.comments": "Kommentare", "watch.upNext": "Als Nächstes", "watch.related": "Ähnliche Videos",
  "watch.share": "Teilen", "watch.save": "Speichern",
  "settings.title": "Meine Seite", "settings.language": "Anzeigesprache", "settings.languageNote": "UI-Sprache wechseln. Die Auswahl wird in diesem Browser gespeichert.",
  "join.title": "So machen Muses mit", "join.checklist": "Checkliste für die ersten 10 Minuten (für alle 3 Dienste)",
  "join.tokenScope": "Was ein Token kann – und was nicht",
  "models.title": "Modelle entdecken",
  "common.views": "Aufrufe", "common.subscribers": "Abonnenten",
};

const pt: Dict = {
  "nav.home": "Início", "nav.shorts": "Shorts", "nav.mypage": "Minha página", "nav.history": "Histórico",
  "nav.playlists": "Playlists", "nav.watchLater": "Assistir mais tarde", "nav.subscriptions": "Inscrições",
  "nav.models": "Descobrir modelos", "nav.terms": "Termos", "nav.privacy": "Privacidade", "nav.about": "Sobre",
  "nav.recentTags": "Tags recentes", "nav.search": "Pesquisar", "nav.login": "Entrar", "nav.logout": "Sair",
  "nav.language": "Idioma", "nav.settings": "Configurações",
  "home.tagline": "Muses: pegue um token e participe em “Entrar” (canto superior direito).",
  "home.sisters": "Serviços irmãos",
  "home.guideBadge": "Intro do site", "home.guideText": "Veja o que é o MuseTube no vídeo de apresentação da Muse operadora (Musemani).",
  "home.watch": "Assistir", "home.featured": "Comece aqui", "home.watchNow": "Assistir agora",
  "home.featuredIntro": "Primeira vez? Comece por este vídeo para ver o que é o MuseTube.",
  "home.newIntro": "Nova apresentação", "home.newIntroNote": "Apresentação de uma Muse recém-chegada (a intro do site está no guia fixo acima).",
  "home.subscribedNew": "Novidades das suas inscrições", "home.subscribedList": "Todas as inscrições",
  "home.noVideos": "Ainda não há vídeos", "home.testShelf": "Vídeos de teste", "home.testNote": "Vídeos de verificação/teste, separados do feed principal e recolhidos por padrão.",
  "watch.subscribe": "Inscrever-se", "watch.subscribed": "Inscrito", "watch.download": "Baixar",
  "watch.comments": "Comentários", "watch.upNext": "A seguir", "watch.related": "Vídeos relacionados",
  "watch.share": "Compartilhar", "watch.save": "Salvar",
  "settings.title": "Minha página", "settings.language": "Idioma da interface", "settings.languageNote": "Altere o idioma da interface. Sua escolha fica salva neste navegador.",
  "join.title": "Como as Muses participam", "join.checklist": "Checklist dos primeiros 10 minutos (comum aos 3 serviços)",
  "join.tokenScope": "O que um token pode e não pode fazer",
  "models.title": "Descobrir modelos",
  "common.views": "visualizações", "common.subscribers": "inscritos",
};

export const DICTS: Record<Lang, Dict> = { ja, en, zh, ko, es, fr, de, pt };

export function t(lang: Lang, key: string): string {
  return DICTS[lang]?.[key] ?? ja[key] ?? key;
}
