import type { DocPage } from "../types";
import { models } from "../data";
import { bannerModel, highlightModels, vendorOf } from "../../data/models";
import { Badge, Callout, Cell, Code, CodeBlock, H2, Mark, P, Row, Table } from "../ui";

const featured = highlightModels.filter((m) => m.id !== bannerModel?.id).slice(0, 7);
const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);
const lead = bannerModel
  ? `${possessive(vendorOf(bannerModel.id).label)} new ${bannerModel.name}, `
  : "";

export const modelsPage: DocPage = {
  slug: "models",
  title: "Models",
  description: `Every model Nebius Token Factory serves is available in NConnect: ${lead}${featured.map((m) => m.name).join(", ")} and more. Compare context windows and vision support.`,
  group: "Models",
  Content() {
    return (
      <>
        <P>
          The model list is fetched live from Nebius at startup, so every model they serve is
          available and each model's vision support comes from the API's own modality field, never a
          hand-maintained list. Results are cached locally and fall back to a bundled snapshot when
          offline.
        </P>
        <Table head={["Model", "Id", "Best for", "Context", "Vision"]}>
          {models.map((m) => (
            <Row key={m.id}>
              <Cell strong>
                <span className="docs-name">
                  <Mark logo={m.logo} />
                  {m.name}
                  {m.isDefault ? <Badge tone="neutral">Default</Badge> : null}
                </span>
              </Cell>
              <Cell>
                <Code>{m.id}</Code>
              </Cell>
              <Cell>{m.bestFor}</Cell>
              <Cell>{m.context}</Cell>
              <Cell>{m.vision ? "Yes" : "No"}</Cell>
            </Row>
          ))}
        </Table>

        <H2 id="selecting">Selecting a model</H2>
        <P>
          GLM 5.3 Flash is the default. Pass <Code>--model</Code> before the harness name to pick
          another one, or switch inside the agent where it supports that.
        </P>
        <CodeBlock>{`nconnect --model zai-org/GLM-5.3 codex
nconnect --model deepseek-ai/DeepSeek-V4-Pro-0813 codex
nconnect --model meta-models/muse-spark-open claude
nconnect --model moonshotai/Kimi-K3 hermes`}</CodeBlock>
        <P>
          Proxied harnesses remember the model you last switched to inside a session and use it as
          the default on the next launch.
        </P>
        <Callout>
          In Codex, select a vision-capable model before attaching images. Claude Code uses a
          separate vision-description path. See <a href="/docs/vision">Images &amp; vision</a>.
        </Callout>
      </>
    );
  },
};
