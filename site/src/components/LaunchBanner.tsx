import { ArrowRight } from "lucide-react";
import { bannerModel, logoOf, playgroundUrl, vendorOf } from "../data/models";

/**
 * Thin announcement bar above the nav for the current model launch.
 * Driven by `banner.modelId` in src/data/models.json; renders nothing when unset.
 */
export function LaunchBanner() {
  if (!bannerModel) return null;
  const { id, name } = bannerModel;
  const logo = logoOf(id);
  return (
    <a
      className="launch-banner"
      href={bannerModel.href ?? playgroundUrl(id)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="launch-banner-tag">New model launch</span>
      {logo ? (
        <img className="launch-banner-logo-chip" src={logo} alt="" width={18} height={18} />
      ) : null}
      <span className="launch-banner-text">
        <strong>{name}</strong> by {vendorOf(id).label} is live on Nebius Token Factory.
        <span className="launch-banner-detail">
          {" "}
          Use it today: <code>nconnect --model {id} claude</code>
        </span>
      </span>
      <span className="launch-banner-cta">
        Try it <ArrowRight size={14} />
      </span>
    </a>
  );
}
