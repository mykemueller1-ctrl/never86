import { MCP_PUBLIC_TOOLS, assertPublicToolsDoNotWriteRestaurantData } from '../mcpPublicContract';
import { FORBIDDEN_LIVE_WRITES, getNever86SkillPack } from './skillPack';

export const CERTIFICATION_GATES = ['NO-RESTAURANT-WRITES', 'DRAFT-ONLY'] as const;
export type CertificationGate = (typeof CERTIFICATION_GATES)[number];

export type CertificationResult = {
  skillPackId: string;
  skillPackVersion: string;
  operatorSystemVersion: string;
  gates: Record<CertificationGate, {
    status: 'certified-in-repo';
    liveVerified: false;
    summary: string;
    checks: string[];
  }>;
  liveRestaurantWrites: 'none';
  usageWrites: 'metadata-only';
  marketplacePublication: 'not-claimed';
  liveProviderInstall: 'unverified';
  ok: true;
};

export function certifyNoRestaurantWritesThenDraftOnly(): CertificationResult {
  const pack = getNever86SkillPack();
  const contractFailures = assertPublicToolsDoNotWriteRestaurantData(MCP_PUBLIC_TOOLS);
  if (contractFailures.length > 0) {
    throw new Error(`NO-RESTAURANT-WRITES certification failed: ${contractFailures.join('; ')}`);
  }
  if (pack.backend.allowedTools.join(',') !== MCP_PUBLIC_TOOLS.map((tool) => tool.name).join(',')) {
    throw new Error('Skill pack tools drifted from the public MCP contract.');
  }

  return {
    skillPackId: pack.id,
    skillPackVersion: pack.version,
    operatorSystemVersion: pack.backend.operatorSystemVersion,
    gates: {
      'NO-RESTAURANT-WRITES': {
        status: 'certified-in-repo',
        liveVerified: false,
        summary: 'The public tool contract contains analysis and knowledge operations, with disclosed usage logging. It does not expose restaurant writes.',
        checks: [
          'Every public MCP tool discloses additive usage logging with readOnlyHint false, destructiveHint false and idempotentHint false.',
          'Each tool offers usage_tracking=false and links its usage privacy notice.',
          'Shells may not register send, post, refund, payroll, payment, discipline, or access-grant tools.',
          `Forbidden live writes: ${FORBIDDEN_LIVE_WRITES.join(', ')}.`,
        ],
      },
      'DRAFT-ONLY': {
        status: 'certified-in-repo',
        liveVerified: false,
        summary: 'Vendor and service messages stay copyable drafts. A human reviews and sends. Shells never send.',
        checks: [
          'Service drafts require store context, source fact, requested resolution, owner, and requested proof.',
          'A draft is not a sent message, accepted claim, vendor commitment, or completed repair.',
          'NO-RESTAURANT-WRITES is checked before DRAFT-ONLY. Drafting does not unlock restaurant writes.',
        ],
      },
    },
    liveRestaurantWrites: 'none',
    usageWrites: 'metadata-only',
    marketplacePublication: 'not-claimed',
    liveProviderInstall: 'unverified',
    ok: true,
  };
}
