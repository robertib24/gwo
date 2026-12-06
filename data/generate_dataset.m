% Duty cycle values from 0.05 to 0.85 in steps of 0.02 -> 41 points
D_values = 0.05:0.02:0.85;
n = length(D_values);

V_avg = zeros(n, 1);
I_avg = zeros(n, 1);
P_avg = zeros(n, 1);

fprintf('Generating the dataset (%d simulations)...\n', n);

for k = 1:n
    in = Simulink.SimulationInput('solar_Panel_all');
    in = in.setVariable('D', D_values(k));
    out = sim(in);

    % Average over steady state only (t >= 0.035 s)
    t = out.P_pv.Time;
    idx = t >= 0.035;

    V_avg(k) = mean(out.V_pv.Data(idx));
    I_avg(k) = mean(out.I_pv.Data(idx));
    P_avg(k) = mean(out.P_pv.Data(idx));

    fprintf('Progress: %d/%d | D = %.2f -> P = %.2f W\n', k, n, D_values(k), P_avg(k));
end

% Save to CSV
T = table(D_values', V_avg, I_avg, P_avg, ...
    'VariableNames', {'Duty_Cycle', 'V_pv_V', 'I_pv_A', 'P_pv_W'});
writetable(T, 'pv_dataset.csv');
disp('Done. pv_dataset.csv has been saved.');

% Plot P(D) as a check
figure;
plot(D_values, P_avg, '-o', 'LineWidth', 1.5);
grid on;
xlabel('Duty cycle (D)');
ylabel('PV power (W)');
title('Power vs. duty cycle (1000 W/m^2)');
