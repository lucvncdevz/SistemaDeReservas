
# Etapa 1: Compilação
FROM mcr.microsoft.com/dotnet/sdk:7.0 AS build

WORKDIR /src

COPY ["SistemaDeReservas.csproj", "./"]

RUN dotnet restore "SistemaDeReservas.csproj"

COPY . .

RUN dotnet publish "SistemaDeReservas.csproj" -c Release -o /app/publish

# Etapa 2: Execução
FROM mcr.microsoft.com/dotnet/aspnet:7.0

WORKDIR /app

COPY --from=build /app/publish .

EXPOSE 8080

CMD ["sh", "-c", "dotnet SistemaDeReservas.dll --urls http://0.0.0.0:$PORT"]
