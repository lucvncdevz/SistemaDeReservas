
FROM mcr.microsoft.com/dotnet/sdk:7.0 AS build

WORKDIR /src

COPY ["SistemaDeReservas/SistemaDeReservas.csproj", "SistemaDeReservas/"]

WORKDIR /src/SistemaDeReservas

RUN dotnet restore "SistemaDeReservas.csproj"

COPY SistemaDeReservas/. .

RUN dotnet publish "SistemaDeReservas.csproj" -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:7.0

WORKDIR /app

COPY --from=build /app/publish .

EXPOSE 8080

ENTRYPOINT ["sh", "-c", "dotnet SistemaDeReservas.dll --urls http://0.0.0.0:${PORT:-8080}"]
