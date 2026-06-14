"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Heart, MessageCircle, Repeat2 } from "lucide-react";
import type { Post, PostFilters } from "@/lib/types";
import { fetchPosts } from "@/lib/api";
import { cn, relativeTime, formatNumber, platformColors } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface PostTimelineProps {
  filters: PostFilters;
}

export function PostTimeline({ filters }: PostTimelineProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const filtersKey = JSON.stringify(filters);

  const loadPosts = async (pageNum: number, append: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPosts({ ...filters, page: pageNum, pageSize: 20 });
      setPosts((prev) => (append ? [...prev, ...res.items] : res.items));
      setTotal(res.total);
      setPage(pageNum);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load posts");
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  useEffect(() => {
    setPosts([]);
    setPage(1);
    loadingRef.current = false;
    loadPosts(1, false);
  }, [filtersKey]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingRef.current && posts.length < total) {
          loadPosts(page + 1, true);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filtersKey, page, posts.length, total]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <p className="text-destructive mb-2">{error}</p>
        <button
          onClick={() => loadPosts(1, false)}
          className="text-sm text-primary underline underline-offset-4 hover:no-underline"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!loading && posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
        <p className="text-lg font-medium">No posts found</p>
        <p className="text-sm">Try adjusting your filters</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      <div ref={sentinelRef} className="h-4" />

      {!loading && posts.length < total && (
        <p className="text-center text-sm text-muted-foreground">
          Scroll for more
        </p>
      )}

      {!loading && posts.length === total && total > 0 && (
        <p className="text-center text-sm text-muted-foreground">
          Showing all {total} posts
        </p>
      )}
    </div>
  );
}

function PostCard({ post }: { post: Post }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card
      className={cn(
        "overflow-hidden border-l-4 transition-all hover:shadow-md animate-fade-in",
        platformColors[post.platform]
      )}
    >
      <div className="p-4">
        <div className="flex items-start justify-between mb-2">
          <span className="font-semibold text-sm">{post.author}</span>
          <Badge variant={post.platform}>
            {post.platform.charAt(0).toUpperCase() + post.platform.slice(1)}
          </Badge>
        </div>

        <div className="relative">
          <p
            className={cn(
              "text-sm text-foreground/90 whitespace-pre-wrap break-words",
              !expanded && "line-clamp-3"
            )}
          >
            {post.text}
          </p>
          {post.text.length > 200 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-xs text-primary mt-1 hover:underline"
            >
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 mt-3 text-muted-foreground text-xs">
          <span className="flex items-center gap-1">
            <Heart className="h-3.5 w-3.5" /> {formatNumber(post.likes)}
          </span>
          <span className="flex items-center gap-1">
            <Repeat2 className="h-3.5 w-3.5" /> {formatNumber(post.shares)}
          </span>
          <span className="flex items-center gap-1">
            <MessageCircle className="h-3.5 w-3.5" /> {formatNumber(post.comments)}
          </span>
        </div>

        <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{relativeTime(post.publishedAt)}</span>
            {post.keywordMatched && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {post.keywordMatched}
              </Badge>
            )}
          </div>
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </Card>
  );
}

function SkeletonCard() {
  return (
    <Card className="overflow-hidden border-l-4 border-l-muted">
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex gap-4">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
        </div>
      </div>
    </Card>
  );
}
