import React, { startTransition, useEffect, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "firebase/firestore";
import {
  ArrowRight,
  BookOpenText,
  Brain,
  Crown,
  Link2,
  RefreshCw,
  ShoppingBag,
  Trophy,
  WandSparkles
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const PARTICIPANT_STORAGE_KEY = "yojeum-teacher-participant-id";

function createParticipantId() {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `teacher-${Date.now()}-${randomPart}`;
}

function getParticipantId() {
  const stored = window.localStorage.getItem(PARTICIPANT_STORAGE_KEY);
  if (stored) {
    return stored;
  }

  const nextId = createParticipantId();
  window.localStorage.setItem(PARTICIPANT_STORAGE_KEY, nextId);
  return nextId;
}

function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function createWorldcupState(toolIds) {
  return {
    currentIndex: 0,
    currentRound: shuffle(toolIds),
    finished: false,
    history: [],
    resultId: null,
    roundWinners: []
  };
}

function createMbtiState() {
  return {
    answers: [],
    currentIndex: 0,
    finished: false,
    resultId: null,
    scoreMap: {}
  };
}

function formatPercent(value) {
  return `${Math.round((value || 0) * 100)}%`;
}

function roundLabel(length) {
  if (length >= 16) return "16강";
  if (length >= 8) return "8강";
  if (length >= 4) return "4강";
  if (length >= 2) return "결승";
  return "우승";
}

function normalizePathname(pathname) {
  if (pathname === "/play") {
    return pathname;
  }

  return "/";
}

async function fetchContent() {
  const response = await fetch("/content.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("CONTENT_LOAD_FAILED");
  }

  return response.json();
}

async function fetchLocalBootstrap() {
  const response = await fetch("/api/bootstrap", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("BOOTSTRAP_FAILED");
  }

  return response.json();
}

async function fetchFirebaseConfig() {
  try {
    const response = await fetch("/firebase-config.json", { cache: "no-store" });
    if (!response.ok) {
      return null;
    }

    const config = await response.json();
    const requiredKeys = ["apiKey", "appId", "authDomain", "projectId"];
    const isValid = requiredKeys.every((key) => typeof config[key] === "string" && config[key].trim());
    return isValid ? config : null;
  } catch {
    return null;
  }
}

function buildSummary(validIds, votes) {
  const counts = {};
  const totalParticipants = Object.keys(votes).length;

  for (const id of validIds) {
    counts[id] = 0;
  }

  for (const resultId of Object.values(votes)) {
    if (counts[resultId] !== undefined) {
      counts[resultId] += 1;
    }
  }

  const ranking = Object.entries(counts)
    .map(([id, count]) => ({
      count,
      id,
      share: totalParticipants === 0 ? 0 : count / totalParticipants
    }))
    .sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }

      return left.id.localeCompare(right.id);
    });

  return {
    leader: ranking[0] || { count: 0, id: null, share: 0 },
    ranking,
    totalParticipants
  };
}

function buildEmptyStats(content) {
  return {
    mbti: buildSummary(content.mbti.resultToolIds, {}),
    worldcup: buildSummary(content.worldcup.toolIds, {})
  };
}

function buildSummaryFromFirestore(validIds, snapshot) {
  const votes = {};
  snapshot.forEach((entry) => {
    const data = entry.data();
    if (typeof data.resultId === "string") {
      votes[entry.id] = data.resultId;
    }
  });

  return buildSummary(validIds, votes);
}

function calculateMbtiResult(scoreMap, priorities) {
  const tallies = priorities.map((toolId) => ({
    id: toolId,
    score: scoreMap[toolId] || 0
  }));

  tallies.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    return priorities.indexOf(left.id) - priorities.indexOf(right.id);
  });

  return tallies[0]?.id ?? priorities[0];
}

function getNextWorldcupState(current, winnerId) {
  const leftId = current.currentRound[current.currentIndex];
  const rightId = current.currentRound[current.currentIndex + 1];
  const nextHistory = [...current.history, { leftId, rightId, winnerId }];
  const nextRoundWinners = [...current.roundWinners, winnerId];
  const nextIndex = current.currentIndex + 2;

  if (nextIndex >= current.currentRound.length) {
    if (nextRoundWinners.length === 1) {
      return {
        nextState: {
          ...current,
          finished: true,
          history: nextHistory,
          resultId: winnerId,
          roundWinners: nextRoundWinners,
          currentIndex: nextIndex
        },
        resultId: winnerId
      };
    }

    return {
      nextState: {
        ...current,
        currentIndex: 0,
        currentRound: [...nextRoundWinners],
        history: nextHistory,
        roundWinners: [],
        resultId: null
      },
      resultId: null
    };
  }

  return {
    nextState: {
      ...current,
      currentIndex: nextIndex,
      history: nextHistory,
      roundWinners: nextRoundWinners
    },
    resultId: null
  };
}

function getNextMbtiState(current, question, optionIndex, priorities) {
  const option = question.options[optionIndex];
  const nextScoreMap = { ...current.scoreMap };

  Object.entries(option.weights).forEach(([toolId, score]) => {
    nextScoreMap[toolId] = (nextScoreMap[toolId] || 0) + score;
  });

  const nextAnswers = [...current.answers, { optionIndex, questionId: question.id }];
  const nextIndex = current.currentIndex + 1;

  if (nextIndex >= priorities.questionCount) {
    const resultId = calculateMbtiResult(nextScoreMap, priorities.resultToolIds);
    return {
      nextState: {
        answers: nextAnswers,
        currentIndex: nextIndex,
        finished: true,
        resultId,
        scoreMap: nextScoreMap
      },
      resultId
    };
  }

  return {
    nextState: {
      answers: nextAnswers,
      currentIndex: nextIndex,
      finished: false,
      resultId: null,
      scoreMap: nextScoreMap
    },
    resultId: null
  };
}

function ProgramStatBlock({ accentClassName, icon: Icon, summary, title, toolsById }) {
  const ranking = summary.ranking.filter((entry) => entry.count > 0).slice(0, 5);
  const leader = summary.leader?.id ? toolsById[summary.leader.id] : null;

  return (
    <div className="space-y-4 rounded-[26px] border border-white/60 bg-white/75 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Icon className="size-4 text-primary" />
            <h4 className="text-sm font-semibold">{title}</h4>
          </div>
          <p className="text-sm text-muted-foreground">
            {summary.totalParticipants === 0
              ? "첫 참가자가 결과를 남기면 실시간 집계가 시작됩니다."
              : `현재 1위는 ${leader?.name ?? "-"}, 선택 비율은 ${formatPercent(summary.leader.share)}입니다.`}
          </p>
        </div>
        <Badge variant="outline">{summary.totalParticipants}명 참여</Badge>
      </div>
      {summary.totalParticipants === 0 ? (
        <div className="rounded-[20px] border border-dashed border-border/90 bg-white/65 px-4 py-6 text-sm text-muted-foreground">
          아직 집계가 없습니다.
        </div>
      ) : (
        <div className="space-y-4">
          {ranking.map((entry) => (
            <div key={entry.id} className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">{toolsById[entry.id].name}</span>
                <span className="text-muted-foreground">
                  {entry.count}표 · {formatPercent(entry.share)}
                </span>
              </div>
              <Progress
                className="h-2.5 bg-black/[0.07]"
                indicatorClassName={accentClassName}
                value={entry.share * 100}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getHomepageFavicon(homepage) {
  try {
    return `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(homepage)}&sz=64`;
  } catch {
    return "";
  }
}

function getHomepageHost(homepage) {
  try {
    return new URL(homepage).hostname.replace(/^www\./, "");
  } catch {
    return homepage;
  }
}

function ToolChoiceCard({ onPick, tool }) {
  const faviconUrl = getHomepageFavicon(tool.homepage);
  const homepageHost = getHomepageHost(tool.homepage);

  return (
    <div className="group h-full rounded-[28px] border border-white/70 bg-white/[0.85] p-6 text-left shadow-[0_20px_50px_rgba(32,28,74,0.08)] transition-all hover:-translate-y-1 hover:border-primary/[0.22] hover:shadow-[0_24px_60px_rgba(38,51,163,0.16)]">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{tool.officialName}</Badge>
        </div>
        <a
          aria-label={`${tool.name} 공식 홈페이지 열기`}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/92 shadow-[0_12px_24px_rgba(39,44,101,0.08)] transition-transform hover:-translate-y-0.5"
          href={tool.homepage}
          rel="noreferrer"
          target="_blank"
          title={`${tool.name} 공식 홈페이지`}
        >
          <img
            alt={`${tool.name} 아이콘`}
            className="size-7 rounded-full"
            src={faviconUrl}
          />
        </a>
      </div>
      <div className="mt-5 space-y-3">
        <h3 className="font-display text-[1.9rem] leading-none text-foreground">{tool.name}</h3>
        <p className="text-sm font-semibold text-primary">{tool.tagline}</p>
        <p className="text-sm leading-7 text-muted-foreground">{tool.summary}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border/90 bg-white/90 px-4 text-sm font-semibold text-foreground transition-transform hover:-translate-y-0.5"
          href={tool.homepage}
          rel="noreferrer"
          target="_blank"
        >
          <img
            alt=""
            aria-hidden="true"
            className="size-4 rounded-full"
            src={faviconUrl}
          />
          {homepageHost}
          <Link2 className="size-4 text-primary" />
        </a>
        <Button onClick={() => onPick(tool.id)} type="button" variant="default">
          선택하기
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Button>
      </div>
    </div>
  );
}

function ResultPanel({ book, mode, summary, tool, toolsById, onRestart }) {
  const title =
    mode === "mbti" && tool.mbtiProfile
      ? `${tool.name} · ${tool.mbtiProfile.title}`
      : `${tool.name} 우승`;

  const description =
    mode === "mbti" && tool.mbtiProfile ? tool.mbtiProfile.summary : tool.summary;

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden border-white/75">
        <CardContent className="grid gap-6 p-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={mode === "mbti" ? "warm" : "electric"}>
                {mode === "mbti" ? "당신의 결과" : "최종 우승"}
              </Badge>
              <Badge variant="outline">{tool.officialName}</Badge>
            </div>
            <div className="space-y-3">
              <h3 className="font-display text-[2.2rem] leading-none text-foreground">{title}</h3>
              <p className="text-base leading-8 text-muted-foreground">{description}</p>
              <p className="text-sm font-semibold text-primary">{tool.tagline}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="default">
                <a href={tool.homepage} rel="noreferrer" target="_blank">
                  <Link2 className="size-4" />
                  공식 홈페이지
                </a>
              </Button>
              <Button asChild variant="warm">
                <a href={book.buyUrl} rel="noreferrer" target="_blank">
                  <ShoppingBag className="size-4" />
                  YES24에서 책 보기
                </a>
              </Button>
            </div>
          </div>
          <div className="story-grid rounded-[28px] border border-primary/10 bg-white/[0.66] p-5">
            <div className="flex items-center gap-2">
              <BookOpenText className="size-4 text-primary" />
              <p className="text-sm font-semibold text-foreground">책에서 바로 찾기</p>
            </div>
            <ScrollArea className="mt-4 h-[230px] pr-4">
              <div className="space-y-4">
                {tool.chapters.map((chapter) => (
                  <div
                    key={`${tool.id}-${chapter.page}`}
                    className="rounded-[22px] border border-white/70 bg-white/[0.78] p-4"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <Badge variant="outline">p.{chapter.page}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-foreground">{chapter.title}</p>
                    <p className="mt-2 text-sm leading-7 text-muted-foreground">
                      {chapter.description}
                    </p>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
      <ProgramStatBlock
        accentClassName={
          mode === "mbti"
            ? "bg-[linear-gradient(90deg,#ff8f4f,#ffbf63)]"
            : "bg-[linear-gradient(90deg,#3f55fb,#34c3ff)]"
        }
        icon={mode === "mbti" ? Brain : Trophy}
        summary={summary}
        title={mode === "mbti" ? "라이브 참가자 결과 분포" : "라이브 참가자 우승 선택 비율"}
        toolsById={toolsById}
      />
      <Button className="w-full sm:w-auto" onClick={onRestart} type="button" variant="soft">
        <RefreshCw className="size-4" />
        {mode === "mbti" ? "다시 검사하기" : "다시 플레이"}
      </Button>
    </div>
  );
}

function HomePanel({ onStartMbti, onStartWorldcup }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button onClick={onStartWorldcup} size="lg" type="button">
        <Crown className="size-4" />
        월드컵 시작
      </Button>
      <Button onClick={onStartMbti} size="lg" type="button" variant="warm">
        <WandSparkles className="size-4" />
        MBTI 시작
      </Button>
    </div>
  );
}

function App() {
  const [pathname, setPathname] = useState(() => normalizePathname(window.location.pathname));
  const [activeProgram, setActiveProgram] = useState("worldcup");
  const [boot, setBoot] = useState(null);
  const [firebaseDb, setFirebaseDb] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [participantId] = useState(() => getParticipantId());
  const [storageMode, setStorageMode] = useState("local");
  const [worldcup, setWorldcup] = useState(null);
  const [mbti, setMbti] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const [content, firebaseConfig] = await Promise.all([
          fetchContent(),
          fetchFirebaseConfig()
        ]);
        if (!mounted) {
          return;
        }

        let payload = {
          ...content,
          stats: buildEmptyStats(content)
        };

        if (firebaseConfig) {
          const app = getApps()[0] || initializeApp(firebaseConfig);
          setFirebaseDb(getFirestore(app));
          setStorageMode("firebase");
        } else {
          try {
            payload = await fetchLocalBootstrap();
            setStorageMode("local");
          } catch {
            setStorageMode("static");
          }
        }

        setBoot(payload);
        setWorldcup(createWorldcupState(payload.worldcup.toolIds));
        setMbti(createMbtiState());
        setLoadError("");
      } catch {
        if (mounted) {
          setLoadError("페이지를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        }
      }
    }

    load();

    return () => {
      mounted = false;
    };
  }, []);

  const isReady = Boolean(boot);

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }

    if (storageMode === "firebase" && firebaseDb) {
      const worldcupRef = collection(firebaseDb, "liveVotes", "worldcup", "votes");
      const mbtiRef = collection(firebaseDb, "liveVotes", "mbti", "votes");
      const handleFirebaseError = async () => {
        try {
          const payload = await fetchLocalBootstrap();
          setBoot((current) =>
            current
              ? {
                  ...current,
                  stats: payload.stats
                }
              : current
          );
          setStorageMode("local");
        } catch {
          setStorageMode("static");
          setLoadError("Firestore가 아직 준비되지 않아 로컬 폴백으로 전환했습니다.");
        }
      };

      const unsubs = [
        onSnapshot(
          worldcupRef,
          (snapshot) => {
            setBoot((current) =>
              current
                ? {
                    ...current,
                    stats: {
                      ...current.stats,
                      worldcup: buildSummaryFromFirestore(current.worldcup.toolIds, snapshot)
                    }
                  }
                : current
            );
          },
          handleFirebaseError
        ),
        onSnapshot(
          mbtiRef,
          (snapshot) => {
            setBoot((current) =>
              current
                ? {
                    ...current,
                    stats: {
                      ...current.stats,
                      mbti: buildSummaryFromFirestore(current.mbti.resultToolIds, snapshot)
                    }
                  }
                : current
            );
          },
          handleFirebaseError
        )
      ];

      return () => {
        unsubs.forEach((unsubscribe) => unsubscribe());
      };
    }

    if (storageMode === "local") {
      const intervalId = window.setInterval(async () => {
        try {
          const payload = await fetchLocalBootstrap();
          setBoot((current) => (current ? { ...current, stats: payload.stats } : current));
        } catch {
          // Keep the current UI state when refresh fails.
        }
      }, 15000);

      return () => window.clearInterval(intervalId);
    }

    return undefined;
  }, [firebaseDb, isReady, storageMode]);

  useEffect(() => {
    function handlePopState() {
      setPathname(normalizePathname(window.location.pathname));
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  async function submitResult(program, resultId) {
    try {
      if (storageMode === "firebase" && firebaseDb) {
        await setDoc(doc(firebaseDb, "liveVotes", program, "votes", participantId), {
          participantId,
          program,
          resultId,
          updatedAt: serverTimestamp()
        });
        return;
      }

      if (storageMode === "local") {
        const response = await fetch("/api/submit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            participantId,
            program,
            resultId
          })
        });

        if (!response.ok) {
          return;
        }

        const payload = await response.json();
        setBoot((current) =>
          current
            ? {
                ...current,
                stats: {
                  ...current.stats,
                  [program]: payload.stats
                }
              }
            : current
        );
      }
    } catch {
      // Keep the current UI state when submit fails.
    }
  }

  function navigate(nextPath, nextProgram = activeProgram) {
    startTransition(() => {
      const normalized = normalizePathname(nextPath);
      if (window.location.pathname !== normalized) {
        window.history.pushState({}, "", normalized);
      }
      setPathname(normalized);
      setActiveProgram(nextProgram);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function restartWorldcup() {
    if (!boot) return;
    setWorldcup(createWorldcupState(boot.worldcup.toolIds));
  }

  function restartMbti() {
    setMbti(createMbtiState());
  }

  function handleWorldcupPick(toolId) {
    const { nextState, resultId } = getNextWorldcupState(worldcup, toolId);
    setWorldcup(nextState);

    if (resultId) {
      submitResult("worldcup", resultId);
    }
  }

  function handleMbtiPick(optionIndex) {
    const question = boot.mbti.questions[mbti.currentIndex];
    const { nextState, resultId } = getNextMbtiState(mbti, question, optionIndex, {
      questionCount: boot.mbti.questions.length,
      resultToolIds: boot.mbti.resultToolIds
    });

    setMbti(nextState);

    if (resultId) {
      submitResult("mbti", resultId);
    }
  }

  if (!boot || !worldcup || !mbti) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4 py-10">
        <Card className="w-full border-white/80">
          <CardContent className="space-y-4 p-8 text-center">
            <Badge variant="electric" className="mx-auto w-fit">
              LIVE SETUP
            </Badge>
            <h1 className="font-display text-4xl text-foreground">라이브 페이지를 준비하는 중입니다.</h1>
            <p className="mx-auto max-w-xl text-sm leading-7 text-muted-foreground">
              {loadError || "에듀테크 데이터와 실시간 집계 보드를 불러오고 있습니다."}
            </p>
            {loadError ? (
              <Button onClick={() => window.location.reload()} type="button" variant="soft">
                <RefreshCw className="size-4" />
                새로고침
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  const toolsById = Object.fromEntries(boot.tools.map((tool) => [tool.id, tool]));
  const worldcupProgress = (worldcup.history.length / (boot.worldcup.toolIds.length - 1)) * 100;
  const currentWorldcupTools = worldcup.finished
    ? []
    : [
        toolsById[worldcup.currentRound[worldcup.currentIndex]],
        toolsById[worldcup.currentRound[worldcup.currentIndex + 1]]
      ];
  const currentQuestion = mbti.finished ? null : boot.mbti.questions[mbti.currentIndex];
  const mbtiProgress = ((mbti.currentIndex + 1) / boot.mbti.questions.length) * 100;
  const isLandingPage = pathname === "/";

  return (
    <div className="mx-auto min-h-screen w-full max-w-[1180px] px-4 py-5 lg:px-6 lg:py-6">
      {isLandingPage ? (
        <Card className="relative overflow-hidden border-white/80">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -left-16 top-0 size-44 rounded-full bg-primary/[0.18] blur-3xl" />
            <div className="absolute -right-10 bottom-0 size-52 rounded-full bg-[#ff9b59]/[0.18] blur-3xl" />
          </div>
          <CardContent className="relative grid gap-6 p-6 lg:grid-cols-[1.05fr_300px] lg:p-8">
            <div className="space-y-6">
              <div className="space-y-4">
                <h1 className="font-display text-[clamp(3rem,5vw,5.2rem)] leading-[0.95] text-foreground">
                  출간 라이브용
                  <br />
                  에듀테크 스테이지
                </h1>
                <p className="text-base leading-8 text-muted-foreground">
                  함께 보고, 바로 고르고, 결과를 확인하는 참여 화면입니다.
                </p>
              </div>
              <HomePanel
                onStartMbti={() => navigate("/play", "mbti")}
                onStartWorldcup={() => navigate("/play", "worldcup")}
              />
            </div>
            <a
              className="group rounded-[30px] border border-white/80 bg-white/[0.78] p-4 shadow-[0_20px_50px_rgba(36,32,82,0.12)]"
              href={boot.book.buyUrl}
              rel="noreferrer"
              target="_blank"
            >
              <img
                alt={boot.book.coverAlt}
                className="w-full rounded-[22px] shadow-[0_22px_48px_rgba(43,35,98,0.16)]"
                src={boot.book.coverImage}
              />
            </a>
          </CardContent>
        </Card>
      ) : (
        <Tabs onValueChange={setActiveProgram} value={activeProgram}>
          <TabsList className="grid grid-cols-2">
            <TabsTrigger value="worldcup">에듀테크 월드컵</TabsTrigger>
            <TabsTrigger value="mbti">에듀테크 MBTI</TabsTrigger>
          </TabsList>

          <TabsContent value="worldcup">
            <Card className="overflow-hidden border-white/80">
              <CardHeader className="gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant="outline">{roundLabel(worldcup.currentRound.length)}</Badge>
                  {!worldcup.finished ? (
                    <Badge variant="outline">
                      {worldcup.currentIndex / 2 + 1} / {worldcup.currentRound.length / 2} 매치
                    </Badge>
                  ) : null}
                </div>
                {!worldcup.finished ? (
                  <div className="space-y-3 rounded-[26px] border border-white/70 bg-white/[0.72] p-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold">전체 진행률</span>
                      <span className="text-muted-foreground">{Math.round(worldcupProgress)}%</span>
                    </div>
                    <Progress value={worldcupProgress} />
                  </div>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-6">
                {!worldcup.finished ? (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {currentWorldcupTools.map((tool) => (
                      <ToolChoiceCard key={tool.id} onPick={handleWorldcupPick} tool={tool} />
                    ))}
                  </div>
                ) : (
                  <ResultPanel
                    book={boot.book}
                    mode="worldcup"
                    onRestart={restartWorldcup}
                    summary={boot.stats.worldcup}
                    tool={toolsById[worldcup.resultId]}
                    toolsById={toolsById}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="mbti">
            <Card className="overflow-hidden border-white/80">
              <CardHeader className="gap-4">
                {!mbti.finished ? (
                  <div className="space-y-4 rounded-[26px] border border-white/70 bg-white/[0.72] p-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold">
                        {mbti.currentIndex + 1} / {boot.mbti.questions.length} 문항
                      </span>
                      <span className="text-muted-foreground">{Math.round(mbtiProgress)}%</span>
                    </div>
                    <Progress
                      indicatorClassName="bg-[linear-gradient(90deg,#ff8f4f,#ffbf63)]"
                      value={mbtiProgress}
                    />
                    <div className="flex flex-wrap gap-2">
                      {boot.mbti.questions.map((question, index) => (
                        <div
                          key={question.id}
                          className={cn(
                            "size-3 rounded-full bg-black/[0.08] transition-colors",
                            index < mbti.currentIndex &&
                              "bg-[linear-gradient(135deg,#ff8f4f,#ffd36d)]"
                          )}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-6">
                {!mbti.finished ? (
                  <Card className="border-white/75 bg-white/[0.78] shadow-none">
                    <CardHeader>
                      <CardTitle className="text-[1.9rem] leading-tight">
                        {currentQuestion.prompt}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 xl:grid-cols-2">
                      {currentQuestion.options.map((option, index) => (
                        <button
                          key={`${currentQuestion.id}-${index}`}
                          className="group rounded-[26px] border border-white/70 bg-white/[0.85] p-5 text-left shadow-[0_20px_50px_rgba(32,28,74,0.08)] transition-all hover:-translate-y-1 hover:border-[#ff8f4f]/[0.28] hover:shadow-[0_24px_60px_rgba(255,143,79,0.16)]"
                          onClick={() => handleMbtiPick(index)}
                          type="button"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <Badge variant="warm">선택 {index + 1}</Badge>
                            <ArrowRight className="size-4 text-[#ff8f4f] transition-transform group-hover:translate-x-1" />
                          </div>
                          <p className="mt-5 text-base font-semibold leading-7 text-foreground">
                            {option.label}
                          </p>
                        </button>
                      ))}
                    </CardContent>
                  </Card>
                ) : (
                  <ResultPanel
                    book={boot.book}
                    mode="mbti"
                    onRestart={restartMbti}
                    summary={boot.stats.mbti}
                    tool={toolsById[mbti.resultId]}
                    toolsById={toolsById}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default App;
