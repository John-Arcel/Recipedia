
#!/bin/sh
set -e

# Install .NET 8 SDK
curl -sSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
chmod +x dotnet-install.sh
./dotnet-install.sh -c 8.0 -InstallDir ./dotnet

# Add the local .NET installation to PATH
export PATH="$PWD/dotnet:$PATH"

# Install npm dependencies
npm ci

# Build Tailwind CSS
npm run css:build

# Publish the Blazor WebAssembly application
dotnet publish Recipedia.csproj -c Release -o output
