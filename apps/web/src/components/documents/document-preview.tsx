"use client";

import { ArrowLeft, Download, Printer } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { documentKinds, fetchPdf, type DocumentKind } from "@/lib/documents";

export function DocumentPreview({ kind, id }: { kind: DocumentKind; id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const meta = documentKinds[kind];

  useEffect(() => {
    let created: string | null = null;
    let cancelled = false;
    fetchPdf(kind, id).then(
      (blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      },
      (reason: Error) => !cancelled && setError(reason.message),
    );
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [kind, id]);

  return (
    <PageContainer>
      <PageHeader
        title={`${meta.one} preview`}
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link href={`${meta.path}/${id}` as Route}>
                <ArrowLeft />
                Back
              </Link>
            </Button>
            {url && (
              <>
                <Button variant="outline" onClick={() => frame.current?.contentWindow?.print()}>
                  <Printer />
                  Print
                </Button>
                <Button asChild>
                  <a href={url} download={`${kind}-${id.slice(-6)}.pdf`}>
                    <Download />
                    Download PDF
                  </a>
                </Button>
              </>
            )}
          </>
        }
      />
      {error ? (
        <FormAlert tone="error">{error}</FormAlert>
      ) : url ? (
        <iframe ref={frame} src={url} title="Document" className="panel h-[80vh] w-full" />
      ) : (
        <Skeleton className="h-[80vh]" />
      )}
    </PageContainer>
  );
}
