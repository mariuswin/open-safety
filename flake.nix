{
  description = "open-safety: Git-native Safety-as-Code (Clingo + Lean 4 + TypeScript)";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in {
      devShells = forAll (pkgs:
        let
          # `open-safety` on PATH inside the dev shell. Runs the CLI from the
          # checkout in $OPEN_SAFETY_ROOT (the repo root by default).
          cli = pkgs.writeShellScriptBin "open-safety" ''
            root="''${OPEN_SAFETY_ROOT:-$PWD}"
            if [ ! -f "$root/packages/cli-reporter/src/cli.ts" ]; then
              echo "open-safety: set OPEN_SAFETY_ROOT to the open-safety checkout" >&2
              exit 2
            fi
            exec ${pkgs.nodejs_24}/bin/node "$root/packages/cli-reporter/src/cli.ts" "$@"
          '';
        in {
        default = pkgs.mkShell {
          packages = [
            cli
            pkgs.nodejs_24 # TypeScript runs via Node's built-in type stripping (no build step)
            pkgs.clingo    # ASP solver for ISO 12100 / EU 2023/1230 rule packs
            pkgs.lean4     # Lean 4 + lake for the ISO 13849-1 kernel
          ];
          shellHook = ''
            if [ -z "''${OPEN_SAFETY_ROOT:-}" ] && [ -f "$PWD/packages/cli-reporter/src/cli.ts" ]; then
              export OPEN_SAFETY_ROOT="$PWD"
            fi
            # pinned JS deps (yaml; typescript + @types/node for type checking) from package-lock.json
            if [ -n "''${OPEN_SAFETY_ROOT:-}" ] && [ ! -d "$OPEN_SAFETY_ROOT/node_modules" ]; then
              (cd "$OPEN_SAFETY_ROOT" && npm ci --no-audit --no-fund --loglevel=error >&2)
            fi
          '';
        };
      });
    };
}
