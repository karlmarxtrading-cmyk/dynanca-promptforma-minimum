import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
export default function MarkdownPreview({ file }: { file: string }) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm]}
      disallowedElements={[
        "img",
        "a",
        "iframe",
        "script",
        "video",
        "audio",
        "source",
      ]}
      unwrapDisallowed
    >
      {file}
    </Markdown>
  );
}
